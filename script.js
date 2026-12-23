/* =========================================================
   PENGATURAN MUDAH — cukup ganti angkanya
   Catatan: durasi yang sudah tersimpan di browser lebih
   diutamakan daripada angka di sini.
   ========================================================= */
const CONFIG = {
    menitFokus: 25,
    menitIstirahatPendek: 5,
    menitIstirahatPanjang: 15,
    menitMaksimal: 180,        // batas saat diputar / diketik
    derajatPerMenit: 6         // 6 = satu putaran penuh 60 menit
};

/* =========================================================
   FOCUSING COLLECTOR - MAIN APPLICATION LOGIC
   ========================================================= */

// Inisialisasi ikon Lucide
lucide.createIcons();

// Utility Toast
let toastTimeout;
function showToast(msg) {
    const toast = document.getElementById('toast');
    document.getElementById('toastText').textContent = msg;
    toast.classList.remove('translate-x-[150%]');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
        toast.classList.add('translate-x-[150%]');
    }, 3000);
}

// Format Detik -> MM:SS
function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
}

// Clean File Name (menghapus ekstensi .mp3, .wav, dll.)
function cleanFileName(name) {
    return name.replace(/\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i, '').replace(/[_-]+/g, ' ').trim();
}

/* =========================================================
   1. STATE & PENGATURAN POMODORO
   ========================================================= */
const STORAGE_KEYS = {
    settings: 'fc_settings_v1',
    stats: 'fc_stats_v1',
    tasks: 'fc_tasks_v1',
    activeTaskId: 'fc_active_task_v1'
};

let settings = JSON.parse(localStorage.getItem(STORAGE_KEYS.settings)) || {
    focusMin: CONFIG.menitFokus,
    shortMin: CONFIG.menitIstirahatPendek,
    longMin: CONFIG.menitIstirahatPanjang,
    autoStart: false,
    chime: true,
    browserNotif: false
};

const todayKey = new Date().toISOString().slice(0, 10);
let stats = JSON.parse(localStorage.getItem(STORAGE_KEYS.stats)) || { date: todayKey, completed: 0 };
if (stats.date !== todayKey) {
    stats = { date: todayKey, completed: 0 };
    localStorage.setItem(STORAGE_KEYS.stats, JSON.stringify(stats));
}

let currentMode = 'focus'; // 'focus' | 'short' | 'long'
let totalSeconds = settings.focusMin * 60;
let remainingSeconds = totalSeconds;
let timerInterval = null;
let isTimerRunning = false;

// DOM Elements Timer
const timerDisplay = document.getElementById('timerDisplay');
const timerStatusText = document.getElementById('timerStatusText');
const progressCircle = document.getElementById('progressCircle');
const CIRCUMFERENCE = 2 * Math.PI * 126; // 791.68
const btnStartPause = document.getElementById('btnStartPause');
const startPauseText = document.getElementById('startPauseText');
const startPauseIcon = document.getElementById('startPauseIcon');
const completedTodayEl = document.getElementById('completedToday');
const sessionLabel = document.getElementById('sessionLabel');
const sessionDot = document.getElementById('sessionDot');
const ambientGlow = document.getElementById('ambientGlow');

completedTodayEl.textContent = stats.completed;

function getModeDuration(mode) {
    if (mode === 'focus') return settings.focusMin * 60;
    if (mode === 'short') return settings.shortMin * 60;
    return settings.longMin * 60;
}

function updateTimerUI() {
    timerDisplay.textContent = formatTime(remainingSeconds);
    const progress = totalSeconds > 0 ? (totalSeconds - remainingSeconds) / totalSeconds : 0;
    const offset = CIRCUMFERENCE * progress;
    progressCircle.style.strokeDashoffset = offset;

    // Tab Title
    const modeName = currentMode === 'focus' ? 'Fokus' : (currentMode === 'short' ? 'Istirahat' : 'Ist. Panjang');
    document.title = isTimerRunning
        ? `${formatTime(remainingSeconds)} — ${modeName} | Focusing Collector`
        : 'Focusing Collector — Pomodoro & Local Music';
}

function switchMode(mode, autoStartNext = false) {
    pauseTimer();
    currentMode = mode;
    totalSeconds = getModeDuration(mode);
    remainingSeconds = totalSeconds;

    // Update Mode Buttons Styling
    document.querySelectorAll('.mode-btn').forEach(btn => {
        const isActive = btn.dataset.mode === mode;
        btn.className = isActive
            ? 'mode-btn flex-1 py-2 rounded-xl text-xs sm:text-sm font-semibold transition shadow ' +
              (mode === 'focus' ? 'bg-emerald-500 text-surface-950' : mode === 'short' ? 'bg-sky-400 text-surface-950' : 'bg-violet-400 text-surface-950')
            : 'mode-btn flex-1 py-2 rounded-xl text-xs sm:text-sm font-medium transition text-gray-400 hover:text-white';
    });

    // Colors & Labels
    ambientGlow.className = 'ambient-glow ' + (mode === 'short' ? 'mode-short' : mode === 'long' ? 'mode-long' : '');
    if (mode === 'focus') {
        progressCircle.style.stroke = '#10b981';
        timerStatusText.textContent = 'Siap Fokus';
        timerStatusText.className = 'text-xs uppercase tracking-widest font-semibold text-emerald-400 mb-1';
        sessionLabel.textContent = `Sesi Fokus • ${settings.focusMin} Menit`;
        sessionDot.className = 'w-2 h-2 rounded-full bg-emerald-400 animate-pulse';
    } else if (mode === 'short') {
        progressCircle.style.stroke = '#38bdf8';
        timerStatusText.textContent = 'Istirahat Pendek';
        timerStatusText.className = 'text-xs uppercase tracking-widest font-semibold text-sky-400 mb-1';
        sessionLabel.textContent = `Istirahat Pendek • ${settings.shortMin} Menit`;
        sessionDot.className = 'w-2 h-2 rounded-full bg-sky-400 animate-pulse';
    } else {
        progressCircle.style.stroke = '#a78bfa';
        timerStatusText.textContent = 'Istirahat Panjang';
        timerStatusText.className = 'text-xs uppercase tracking-widest font-semibold text-violet-400 mb-1';
        sessionLabel.textContent = `Istirahat Panjang • ${settings.longMin} Menit`;
        sessionDot.className = 'w-2 h-2 rounded-full bg-violet-400 animate-pulse';
    }

    updateTimerUI();
    if (autoStartNext) startTimer();
}

function startTimer() {
    if (isTimerRunning) return;
    isTimerRunning = true;
    startPauseText.textContent = 'Jeda';
    startPauseIcon.setAttribute('data-lucide', 'pause');
    lucide.createIcons();
    timerStatusText.textContent = currentMode === 'focus' ? 'Sedang Fokus...' : 'Sedang Istirahat...';

    timerInterval = setInterval(() => {
        if (remainingSeconds > 0) {
            remainingSeconds--;
            updateTimerUI();
        } else {
            handleTimerComplete();
        }
    }, 1000);
}

function pauseTimer() {
    isTimerRunning = false;
    clearInterval(timerInterval);
    startPauseText.textContent = 'Mulai';
    startPauseIcon.setAttribute('data-lucide', 'play');
    lucide.createIcons();
    if (remainingSeconds === totalSeconds) {
        timerStatusText.textContent = currentMode === 'focus' ? 'Siap Fokus' : 'Siap Istirahat';
    } else {
        timerStatusText.textContent = 'Dijeda';
    }
    updateTimerUI();
}

function resetTimer() {
    pauseTimer();
    remainingSeconds = totalSeconds;
    updateTimerUI();
}

function handleTimerComplete() {
    pauseTimer();
    if (settings.chime) playChimeSound();

    if (currentMode === 'focus') {
        stats.completed++;
        localStorage.setItem(STORAGE_KEYS.stats, JSON.stringify(stats));
        completedTodayEl.textContent = stats.completed;

        // Increment active task progress
        if (activeTaskId) {
            const task = tasks.find(t => t.id === activeTaskId);
            if (task) {
                task.donePomo = (task.donePomo || 0) + 1;
                saveTasks();
                renderTasks();
            }
        }

        sendBrowserNotification('Sesi Fokus Selesai! 🎉', 'Kerja bagus! Waktunya istirahat sejenak.');
        showToast('Sesi Fokus selesai! Waktunya istirahat.');
        const nextMode = stats.completed % 4 === 0 ? 'long' : 'short';
        switchMode(nextMode, settings.autoStart);
    } else {
        sendBrowserNotification('Istirahat Selesai! ⚡', 'Siap kembali fokus dengan sesi berikutnya?');
        showToast('Istirahat selesai! Kembali fokus.');
        switchMode('focus', settings.autoStart);
    }
}

// Event Listeners Timer
btnStartPause.addEventListener('click', () => isTimerRunning ? pauseTimer() : startTimer());
document.getElementById('btnResetTimer').addEventListener('click', resetTimer);
document.getElementById('btnSkipTimer').addEventListener('click', () => {
    if (currentMode === 'focus') {
        switchMode(stats.completed % 4 === 3 ? 'long' : 'short');
    } else {
        switchMode('focus');
    }
});
document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => switchMode(btn.dataset.mode));
});

/* =========================================================
   2. WEB AUDIO API: CHIME & AMBIENT SOUND SYNTHESIZER
   ========================================================= */
let audioCtx = null;
function ensureAudioCtx() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
}

// Soft Chime Notification
function playChimeSound() {
    try {
        const ctx = ensureAudioCtx();
        const now = ctx.currentTime;
        const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
        notes.forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + i * 0.12);
            gain.gain.setValueAtTime(0, now + i * 0.12);
            gain.gain.linearRampToValueAtTime(0.18, now + i * 0.12 + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 1.4);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + i * 0.12);
            osc.stop(now + i * 0.12 + 1.5);
        });
    } catch (e) {
        console.warn('Web Audio tidak tersedia', e);
    }
}

// Browser Notification
function sendBrowserNotification(title, body) {
    if (settings.browserNotif && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(title, { body });
    }
}

// Ambient Synthesizer Nodes
const ambientNodes = {};
function createNoiseBuffer(ctx, type) {
    const bufferSize = 2 * ctx.sampleRate;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    if (type === 'white') {
        for (let i = 0; i < bufferSize; i++) output[i] = Math.random() * 2 - 1;
    } else if (type === 'brown') {
        let lastOut = 0.0;
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            output[i] = (lastOut + (0.02 * white)) / 1.02;
            lastOut = output[i];
            output[i] *= 3.5;
        }
    } else if (type === 'rain') {
        // Soft pink-ish filtered noise for rain feel
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
            b6 = white * 0.115926;
        }
    }
    return buffer;
}

function setAmbientVolume(type, percent) {
    const label = document.getElementById(`vol${type.charAt(0).toUpperCase() + type.slice(1)}Label`);
    const btn = document.getElementById(`toggle${type.charAt(0).toUpperCase() + type.slice(1)}`);
    label.textContent = `${percent}%`;

    if (percent <= 0) {
        if (ambientNodes[type]) {
            ambientNodes[type].gain.gain.value = 0;
        }
        btn.classList.remove('bg-emerald-500/20', 'text-emerald-400', 'border-emerald-500/40');
        return;
    }

    const ctx = ensureAudioCtx();
    if (!ambientNodes[type]) {
        const source = ctx.createBufferSource();
        source.buffer = createNoiseBuffer(ctx, type);
        source.loop = true;

        const gain = ctx.createGain();
        gain.gain.value = 0;

        source.connect(gain);
        gain.connect(ctx.destination);
        source.start();
        ambientNodes[type] = { source, gain };
    }

    ambientNodes[type].gain.gain.value = (percent / 100) * 0.25;
    btn.classList.add('bg-emerald-500/20', 'text-emerald-400', 'border-emerald-500/40');
}

['rain', 'white', 'brown'].forEach(type => {
    const cap = type.charAt(0).toUpperCase() + type.slice(1);
    const slider = document.getElementById(`vol${cap}`);
    const btn = document.getElementById(`toggle${cap}`);

    slider.addEventListener('input', (e) => setAmbientVolume(type, parseInt(e.target.value, 10)));
    btn.addEventListener('click', () => {
        const newVal = parseInt(slider.value, 10) > 0 ? 0 : 45;
        slider.value = newVal;
        setAmbientVolume(type, newVal);
    });
});

/* =========================================================
   3. SPOTIFY-STYLE LOCAL MUSIC PLAYER
   ========================================================= */
const audio = document.getElementById('audioPlayer');
const inputFolder = document.getElementById('inputFolder');
const inputFiles = document.getElementById('inputFiles');
const trackListEl = document.getElementById('trackList');
const playlistEmptyState = document.getElementById('playlistEmptyState');
const playlistStats = document.getElementById('playlistStats');
const searchTrackInput = document.getElementById('searchTrack');
const musicDropZone = document.getElementById('musicDropZone');

// Player Bar DOM
const nowPlayingTitle = document.getElementById('nowPlayingTitle');
const nowPlayingSub = document.getElementById('nowPlayingSub');
const musicPlayIcon = document.getElementById('musicPlayIcon');
const seekBar = document.getElementById('seekBar');
const currentTimeEl = document.getElementById('currentTime');
const totalTimeEl = document.getElementById('totalTime');
const volumeBar = document.getElementById('volumeBar');
const volumeIcon = document.getElementById('volumeIcon');
const btnShuffle = document.getElementById('btnShuffle');
const btnRepeat = document.getElementById('btnRepeat');
const repeatOneBadge = document.getElementById('repeatOneBadge');

let playlist = []; // { id, name, file, url, duration }
let currentTrackIndex = -1;
let isShuffle = false;
let repeatMode = 'off'; // 'off' | 'all' | 'one'

audio.volume = 0.8;

// Open file pickers
document.getElementById('btnChooseFolder').addEventListener('click', () => inputFolder.click());
document.getElementById('btnChooseFiles').addEventListener('click', () => inputFiles.click());

function handleIncomingFiles(fileList) {
    const audioFiles = Array.from(fileList).filter(f =>
        f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(f.name)
    );
    if (audioFiles.length === 0) {
        showToast('Tidak ditemukan file audio yang didukung.');
        return;
    }

    audioFiles.forEach(file => {
        const url = URL.createObjectURL(file);
        const track = {
            id: crypto.randomUUID(),
            name: cleanFileName(file.name),
            fileName: file.name,
            url,
            duration: null
        };
        playlist.push(track);

        // Read metadata duration asynchronously
        const tempAudio = new Audio();
        tempAudio.src = url;
        tempAudio.addEventListener('loadedmetadata', () => {
            track.duration = tempAudio.duration;
            renderPlaylist();
        });
    });

    renderPlaylist();
    showToast(`${audioFiles.length} lagu ditambahkan ke playlist.`);

    // Auto load first track if nothing selected
    if (currentTrackIndex === -1 && playlist.length > 0) {
        loadTrack(0, false);
    }
}

inputFolder.addEventListener('change', (e) => {
    handleIncomingFiles(e.target.files);
    e.target.value = '';
});
inputFiles.addEventListener('change', (e) => {
    handleIncomingFiles(e.target.files);
    e.target.value = '';
});

// Drag & Drop Support
['dragenter', 'dragover'].forEach(evt => {
    musicDropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        musicDropZone.classList.add('drop-active');
    });
});
['dragleave', 'drop'].forEach(evt => {
    musicDropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        musicDropZone.classList.remove('drop-active');
    });
});
musicDropZone.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files) {
        handleIncomingFiles(e.dataTransfer.files);
    }
});

function renderPlaylist() {
    const query = searchTrackInput.value.toLowerCase().trim();
    playlistStats.textContent = `${playlist.length} lagu di playlist`;

    if (playlist.length === 0) {
        trackListEl.innerHTML = '';
        playlistEmptyState.classList.remove('hidden');
        return;
    }
    playlistEmptyState.classList.add('hidden');

    const filtered = playlist
        .map((track, idx) => ({ track, idx }))
        .filter(item => item.track.name.toLowerCase().includes(query));

    trackListEl.innerHTML = filtered.map(({ track, idx }) => {
        const isActive = idx === currentTrackIndex;
        const isPlayingNow = isActive && !audio.paused;

        return `
        <div data-index="${idx}" class="track-row group grid grid-cols-[28px_1fr_52px_28px] gap-2 items-center px-2 py-2 rounded-xl cursor-pointer transition ${
            isActive ? 'bg-emerald-500/15 text-emerald-300' : 'hover:bg-surface-800/80 text-gray-300'
        }">
            <div class="flex items-center justify-center text-xs tabular-nums">
                ${isActive ? `
                    <div class="eq-container ${isPlayingNow ? '' : 'eq-paused'}">
                        <span class="eq-bar"></span>
                        <span class="eq-bar"></span>
                        <span class="eq-bar"></span>
                    </div>
                ` : `<span class="text-gray-500 group-hover:text-white">${idx + 1}</span>`}
            </div>
            <div class="truncate text-xs font-medium ${isActive ? 'text-emerald-300 font-semibold' : 'text-gray-200'}">
                ${track.name}
            </div>
            <div class="text-right text-[11px] text-gray-400 tabular-nums">
                ${track.duration ? formatTime(track.duration) : '--:--'}
            </div>
            <button data-remove="${idx}" title="Hapus lagu" class="remove-track opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 transition flex items-center justify-center">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
        </div>`;
    }).join('');

    lucide.createIcons();

    // Row click listeners
    trackListEl.querySelectorAll('.track-row').forEach(row => {
        row.addEventListener('click', (e) => {
            if (e.target.closest('.remove-track')) return;
            const idx = parseInt(row.dataset.index, 10);
            if (idx === currentTrackIndex) {
                togglePlayMusic();
            } else {
                loadTrack(idx, true);
            }
        });
    });

    // Remove track listeners
    trackListEl.querySelectorAll('.remove-track').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = parseInt(btn.dataset.remove, 10);
            URL.revokeObjectURL(playlist[idx].url);
            playlist.splice(idx, 1);

            if (idx === currentTrackIndex) {
                audio.pause();
                audio.src = '';
                currentTrackIndex = -1;
                nowPlayingTitle.textContent = 'Belum ada lagu';
                nowPlayingSub.textContent = 'Pilih folder atau file lokal';
                updatePlayIcon();
            } else if (idx < currentTrackIndex) {
                currentTrackIndex--;
            }
            renderPlaylist();
        });
    });
}

searchTrackInput.addEventListener('input', renderPlaylist);

document.getElementById('btnClearPlaylist').addEventListener('click', () => {
    if (playlist.length === 0) return;
    playlist.forEach(t => URL.revokeObjectURL(t.url));
    playlist = [];
    currentTrackIndex = -1;
    audio.pause();
    audio.src = '';
    nowPlayingTitle.textContent = 'Belum ada lagu';
    nowPlayingSub.textContent = 'Pilih folder atau file lokal';
    currentTimeEl.textContent = '0:00';
    totalTimeEl.textContent = '0:00';
    seekBar.value = 0;
    updatePlayIcon();
    renderPlaylist();
    showToast('Playlist dibersihkan.');
});

function loadTrack(index, autoPlay = true) {
    if (index < 0 || index >= playlist.length) return;
    currentTrackIndex = index;
    const track = playlist[index];
    audio.src = track.url;
    nowPlayingTitle.textContent = track.name;
    nowPlayingSub.textContent = `Trek ${index + 1} dari ${playlist.length}`;
    if (autoPlay) {
        audio.play().catch(() => {});
    }
    updatePlayIcon();
    renderPlaylist();
}

function togglePlayMusic() {
    if (playlist.length === 0) {
        showToast('Tambahkan lagu terlebih dahulu.');
        return;
    }
    if (currentTrackIndex === -1) {
        loadTrack(0, true);
        return;
    }
    if (audio.paused) {
        audio.play();
    } else {
        audio.pause();
    }
    updatePlayIcon();
    renderPlaylist();
}

function updatePlayIcon() {
    musicPlayIcon.setAttribute('data-lucide', audio.paused ? 'play' : 'pause');
    lucide.createIcons();
}

function playNext() {
    if (playlist.length === 0) return;
    if (isShuffle && playlist.length > 1) {
        let rand;
        do {
            rand = Math.floor(Math.random() * playlist.length);
        } while (rand === currentTrackIndex);
        loadTrack(rand, true);
    } else {
        const next = (currentTrackIndex + 1) % playlist.length;
        loadTrack(next, true);
    }
}

function playPrev() {
    if (playlist.length === 0) return;
    if (audio.currentTime > 3) {
        audio.currentTime = 0;
        return;
    }
    const prev = (currentTrackIndex - 1 + playlist.length) % playlist.length;
    loadTrack(prev, true);
}

document.getElementById('btnPlayPauseMusic').addEventListener('click', togglePlayMusic);
document.getElementById('btnNext').addEventListener('click', playNext);
document.getElementById('btnPrev').addEventListener('click', playPrev);

btnShuffle.addEventListener('click', () => {
    isShuffle = !isShuffle;
    btnShuffle.classList.toggle('text-emerald-400', isShuffle);
    btnShuffle.classList.toggle('text-gray-400', !isShuffle);
    showToast(isShuffle ? 'Mode Acak (Shuffle) aktif' : 'Mode Acak nonaktif');
});

btnRepeat.addEventListener('click', () => {
    if (repeatMode === 'off') {
        repeatMode = 'all';
        btnRepeat.classList.add('text-emerald-400');
        btnRepeat.classList.remove('text-gray-400');
        repeatOneBadge.classList.add('hidden');
        showToast('Ulangi Semua Lagu');
    } else if (repeatMode === 'all') {
        repeatMode = 'one';
        repeatOneBadge.classList.remove('hidden');
        showToast('Ulangi Satu Lagu');
    } else {
        repeatMode = 'off';
        btnRepeat.classList.remove('text-emerald-400');
        btnRepeat.classList.add('text-gray-400');
        repeatOneBadge.classList.add('hidden');
        showToast('Ulangi Nonaktif');
    }
});

audio.addEventListener('timeupdate', () => {
    if (audio.duration) {
        seekBar.value = (audio.currentTime / audio.duration) * 100;
        currentTimeEl.textContent = formatTime(audio.currentTime);
        totalTimeEl.textContent = formatTime(audio.duration);
    }
});

audio.addEventListener('ended', () => {
    if (repeatMode === 'one') {
        audio.currentTime = 0;
        audio.play();
    } else if (repeatMode === 'all' || currentTrackIndex < playlist.length - 1 || isShuffle) {
        playNext();
    } else {
        updatePlayIcon();
        renderPlaylist();
    }
});

audio.addEventListener('play', () => { updatePlayIcon(); renderPlaylist(); });
audio.addEventListener('pause', () => { updatePlayIcon(); renderPlaylist(); });

seekBar.addEventListener('input', () => {
    if (audio.duration) {
        audio.currentTime = (seekBar.value / 100) * audio.duration;
    }
});

// Volume & Mute
volumeBar.addEventListener('input', () => {
    audio.volume = volumeBar.value / 100;
    audio.muted = audio.volume === 0;
    updateVolumeIcon();
});

function toggleMute() {
    audio.muted = !audio.muted;
    updateVolumeIcon();
}

function updateVolumeIcon() {
    const name = (audio.muted || audio.volume === 0) ? 'volume-x' : audio.volume < 0.5 ? 'volume-1' : 'volume-2';
    volumeIcon.setAttribute('data-lucide', name);
    lucide.createIcons();
}
document.getElementById('btnMute').addEventListener('click', toggleMute);

/* =========================================================
   4. QUICK TASK LIST (LOCALSTORAGE)
   ========================================================= */
let tasks = JSON.parse(localStorage.getItem(STORAGE_KEYS.tasks)) || [];
let activeTaskId = localStorage.getItem(STORAGE_KEYS.activeTaskId) || null;

const taskForm = document.getElementById('taskForm');
const taskInput = document.getElementById('taskInput');
const taskEstInput = document.getElementById('taskEstInput');
const taskListEl = document.getElementById('taskList');
const taskEmptyState = document.getElementById('taskEmptyState');
const taskCounter = document.getElementById('taskCounter');
const activeTaskText = document.getElementById('activeTaskText');

function saveTasks() {
    localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(tasks));
    if (activeTaskId) localStorage.setItem(STORAGE_KEYS.activeTaskId, activeTaskId);
    else localStorage.removeItem(STORAGE_KEYS.activeTaskId);
}

function renderTasks() {
    const doneCount = tasks.filter(t => t.done).length;
    taskCounter.textContent = `${doneCount}/${tasks.length}`;

    const activeTask = tasks.find(t => t.id === activeTaskId);
    activeTaskText.textContent = activeTask ? activeTask.title : 'Pilih satu tugas fokus dari daftar';

    if (tasks.length === 0) {
        taskListEl.innerHTML = '';
        taskEmptyState.classList.remove('hidden');
        return;
    }
    taskEmptyState.classList.add('hidden');

    taskListEl.innerHTML = tasks.map(t => {
        const isActive = t.id === activeTaskId;
        return `
        <div data-id="${t.id}" class="task-item group flex items-center gap-2.5 p-2.5 rounded-xl border transition cursor-pointer ${
            isActive ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-surface-800/50 border-surface-700/50 hover:border-surface-600'
        }">
            <button data-toggle="${t.id}" class="w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                t.done ? 'bg-emerald-500 border-emerald-500 text-surface-950' : 'border-gray-500 hover:border-emerald-400'
            }">
                ${t.done ? '<i data-lucide="check" class="w-3 h-3 stroke-[3]"></i>' : ''}
            </button>
            <span class="flex-1 text-xs truncate ${t.done ? 'line-through text-gray-500' : 'text-gray-200'}">${t.title}</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded bg-surface-900 text-gray-400 tabular-nums shrink-0">${t.donePomo || 0}/${t.est}</span>
            <button data-del="${t.id}" class="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 transition">
                <i data-lucide="x" class="w-3.5 h-3.5"></i>
            </button>
        </div>`;
    }).join('');

    lucide.createIcons();

    taskListEl.querySelectorAll('.task-item').forEach(el => {
        el.addEventListener('click', (e) => {
            if (e.target.closest('button')) return;
            activeTaskId = el.dataset.id;
            saveTasks();
            renderTasks();
        });
    });

    taskListEl.querySelectorAll('[data-toggle]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const t = tasks.find(item => item.id === btn.dataset.toggle);
            if (t) {
                t.done = !t.done;
                saveTasks();
                renderTasks();
            }
        });
    });

    taskListEl.querySelectorAll('[data-del]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.dataset.del;
            tasks = tasks.filter(item => item.id !== id);
            if (activeTaskId === id) activeTaskId = null;
            saveTasks();
            renderTasks();
        });
    });
}

taskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = taskInput.value.trim();
    if (!title) return;
    const newTask = {
        id: crypto.randomUUID(),
        title,
        est: parseInt(taskEstInput.value, 10) || 1,
        donePomo: 0,
        done: false
    };
    tasks.push(newTask);
    if (!activeTaskId) activeTaskId = newTask.id;
    taskInput.value = '';
    taskEstInput.value = 1;
    saveTasks();
    renderTasks();
});

document.getElementById('btnClearCompletedTasks').addEventListener('click', () => {
    tasks = tasks.filter(t => !t.done);
    if (!tasks.find(t => t.id === activeTaskId)) activeTaskId = null;
    saveTasks();
    renderTasks();
});

/* =========================================================
   5. MODALS, ZEN MODE & KEYBOARD SHORTCUTS
   ========================================================= */
const settingsModal = document.getElementById('settingsModal');
const shortcutsModal = document.getElementById('shortcutsModal');

function openSettings() {
    document.getElementById('setFocusMin').value = settings.focusMin;
    document.getElementById('setShortMin').value = settings.shortMin;
    document.getElementById('setLongMin').value = settings.longMin;
    document.getElementById('setAutoStart').checked = settings.autoStart;
    document.getElementById('setChime').checked = settings.chime;
    document.getElementById('setBrowserNotif').checked = settings.browserNotif;
    settingsModal.classList.remove('hidden');
    settingsModal.classList.add('flex');
}

function closeSettings() {
    settingsModal.classList.add('hidden');
    settingsModal.classList.remove('flex');
}

document.getElementById('btnSettings').addEventListener('click', openSettings);
document.getElementById('closeSettings').addEventListener('click', closeSettings);
document.getElementById('cancelSettings').addEventListener('click', closeSettings);

document.getElementById('saveSettings').addEventListener('click', () => {
    settings.focusMin = Math.max(1, parseInt(document.getElementById('setFocusMin').value, 10) || CONFIG.menitFokus);
    settings.shortMin = Math.max(1, parseInt(document.getElementById('setShortMin').value, 10) || CONFIG.menitIstirahatPendek);
    settings.longMin = Math.max(1, parseInt(document.getElementById('setLongMin').value, 10) || CONFIG.menitIstirahatPanjang);
    settings.autoStart = document.getElementById('setAutoStart').checked;
    settings.chime = document.getElementById('setChime').checked;
    settings.browserNotif = document.getElementById('setBrowserNotif').checked;

    if (settings.browserNotif && 'Notification' in window && Notification.permission !== 'granted') {
        Notification.requestPermission();
    }

    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    switchMode(currentMode, false);
    closeSettings();
    showToast('Pengaturan disimpan.');
});

// Shortcuts Modal
function toggleShortcuts() {
    shortcutsModal.classList.toggle('hidden');
    shortcutsModal.classList.toggle('flex');
}
document.getElementById('btnShortcuts').addEventListener('click', toggleShortcuts);
document.getElementById('closeShortcuts').addEventListener('click', toggleShortcuts);

// Zen Mode Toggle
function toggleZenMode() {
    const isZen = document.body.classList.toggle('zen-mode');
    const btn = document.getElementById('btnZenMode');
    btn.querySelector('span').textContent = isZen ? 'Keluar Zen' : 'Mode Zen';
    btn.classList.toggle('border-emerald-500', isZen);
    btn.classList.toggle('text-emerald-300', isZen);
}
document.getElementById('btnZenMode').addEventListener('click', toggleZenMode);

// Global Keyboard Shortcuts
document.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;

    if (e.code === 'Space') {
        e.preventDefault();
        isTimerRunning ? pauseTimer() : startTimer();
    } else if (e.key.toLowerCase() === 'r') {
        resetTimer();
    } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
    } else if (e.key.toLowerCase() === 'z') {
        toggleZenMode();
    } else if (e.key === '?') {
        toggleShortcuts();
    }
});

// Initial Render
renderTasks();
switchMode(currentMode);


/* =========================================================
   ATUR WAKTU: PUTAR LINGKARAN ATAU KETIK ANGKA
   ========================================================= */
const timerRing = progressCircle.closest('svg').parentElement;

function setDurasi(menit) {
    menit = Math.min(CONFIG.menitMaksimal, Math.max(1, Math.round(menit)));
    const kunci = currentMode + 'Min'; // focusMin / shortMin / longMin
    settings[kunci] = menit;
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    switchMode(currentMode);
}

// --- Putar lingkaran ---
let putar = null; // data selama lingkaran sedang diputar

function posisiPointer(x, y) {
    const r = timerRing.getBoundingClientRect();
    const dx = x - (r.left + r.width / 2);
    const dy = y - (r.top + r.height / 2);
    return {
        sudut: Math.atan2(dy, dx) * 180 / Math.PI,
        diCincin: Math.abs(Math.hypot(dx, dy) / (r.width / 2) - 0.9) < 0.18
    };
}

timerRing.addEventListener('pointerdown', (e) => {
    const p = posisiPointer(e.clientX, e.clientY);
    if (!p.diCincin) return;
    if (isTimerRunning) return showToast('Jeda timer dulu untuk mengubah waktu.');
    e.preventDefault();
    if (document.activeElement === timerDisplay) timerDisplay.blur();
    timerRing.setPointerCapture(e.pointerId);
    putar = { sudut: p.sudut, menit: settings[currentMode + 'Min'] };
});

timerRing.addEventListener('pointermove', (e) => {
    const p = posisiPointer(e.clientX, e.clientY);
    timerRing.style.cursor = putar ? 'grabbing' : (p.diCincin && !isTimerRunning ? 'grab' : '');
    if (!putar) return;
    let selisih = p.sudut - putar.sudut;
    if (selisih > 180) selisih -= 360;
    if (selisih < -180) selisih += 360;
    putar.sudut = p.sudut;
    putar.menit = Math.min(CONFIG.menitMaksimal, Math.max(1, putar.menit + selisih / CONFIG.derajatPerMenit));
    if (Math.round(putar.menit) !== settings[currentMode + 'Min']) setDurasi(putar.menit);
});

['pointerup', 'pointercancel'].forEach(nama =>
    timerRing.addEventListener(nama, () => putar = null));

// cegah layar HP ikut bergeser saat cincin diputar
timerRing.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (!isTimerRunning && posisiPointer(t.clientX, t.clientY).diCincin) e.preventDefault();
}, { passive: false });

// --- Ketik langsung di angka ---
let sedangKetik = false;
let batalKetik = false;
timerDisplay.contentEditable = 'true';
timerDisplay.inputMode = 'numeric';
timerDisplay.style.cursor = 'text';
timerDisplay.title = 'Klik untuk mengetik menit, atau putar lingkaran';

timerDisplay.addEventListener('focus', () => {
    if (isTimerRunning) {
        timerDisplay.blur();
        return showToast('Jeda timer dulu untuk mengubah waktu.');
    }
    sedangKetik = true;
    batalKetik = false;
    timerDisplay.textContent = settings[currentMode + 'Min'];
    setTimeout(() => window.getSelection().selectAllChildren(timerDisplay), 0);
});

timerDisplay.addEventListener('keydown', (e) => {
    e.stopPropagation(); // supaya Spasi / R / M / Z tidak ikut jalan
    if (e.key === 'Escape') batalKetik = true;
    if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        timerDisplay.blur();
    }
});

timerDisplay.addEventListener('blur', () => {
    if (!sedangKetik) return;
    sedangKetik = false;
    const menit = parseInt(timerDisplay.textContent, 10);
    if (!batalKetik && menit > 0 && menit !== settings[currentMode + 'Min']) setDurasi(menit);
    else updateTimerUI(); // tidak berubah: sesi yang dijeda tetap aman
});

/* =========================================================
   KNOB BERGARIS (seperti knob multimeter)
   ========================================================= */
const KNOB = {
    jumlahGaris: 60,      // banyaknya garis
    garisBesarTiap: 5,    // setiap garis ke-5 dibuat lebih panjang
    radiusLuar: 118,
    panjangGaris: 6,
    panjangGarisBesar: 10
};

function buatSVG(tag, atribut) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const nama in atribut) el.setAttribute(nama, atribut[nama]);
    return el;
}

const knob = buatSVG('g', { class: 'knob' });
for (let i = 0; i < KNOB.jumlahGaris; i++) {
    const besar = i % KNOB.garisBesarTiap === 0;
    const panjang = besar ? KNOB.panjangGarisBesar : KNOB.panjangGaris;
    knob.appendChild(buatSVG('line', {
        x1: 140, x2: 140,
        y1: 140 - KNOB.radiusLuar,
        y2: 140 - KNOB.radiusLuar + panjang,
        class: besar ? 'knob-garis knob-garis-besar' : 'knob-garis',
        transform: `rotate(${i * 360 / KNOB.jumlahGaris} 140 140)`
    }));
}
const penunjuk = buatSVG('line', { x1: 140, x2: 140, y1: 22, y2: 36, class: 'knob-penunjuk' });
knob.appendChild(penunjuk);
progressCircle.ownerSVGElement.appendChild(knob);

function putarKnob() {
    knob.style.transform = `rotate(${settings[currentMode + 'Min'] * CONFIG.derajatPerMenit}deg)`;
    penunjuk.style.stroke = progressCircle.style.stroke || '#10b981';
}

// knob ikut diperbarui setiap kali tampilan timer diperbarui
const updateTanpaKnob = updateTimerUI;
updateTimerUI = function () {
    updateTanpaKnob();
    putarKnob();
};
putarKnob();

// garis menyala selama knob sedang diputar
timerRing.addEventListener('pointerdown', () => { if (putar) knob.classList.add('knob-aktif'); });
['pointerup', 'pointercancel'].forEach(nama =>
    timerRing.addEventListener(nama, () => knob.classList.remove('knob-aktif')));

/* =========================================================
   TAMBAHKAN KODE FITUR BARU DI BAWAH GARIS INI
   ========================================================= */
