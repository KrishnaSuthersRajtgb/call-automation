import { UltravoxSession } from 'https://esm.sh/ultravox-client@0.3.6';

const startBtn = document.getElementById('startBtn');
const muteBtn = document.getElementById('muteBtn');
const endBtn = document.getElementById('endBtn');
const clearBtn = document.getElementById('clearBtn');
const customerNameInput = document.getElementById('customerName');
const transcriptFeed = document.getElementById('transcriptFeed');
const statusText = document.getElementById('statusText');
const statusDot = document.getElementById('statusDot');
const voiceOrb = document.getElementById('voiceOrb');
const orbCaption = document.getElementById('orbCaption');
const brandTitle = document.getElementById('brandTitle');
const callTimer = document.getElementById('callTimer');

let session = null;
let isMuted = false;
let timerInterval = null;
let callStartedAt = null;

function startTimer() {
  stopTimer();
  callStartedAt = Date.now();
  callTimer.textContent = '00:00';
  callTimer.classList.add('visible');
  timerInterval = setInterval(() => {
    const secs = Math.floor((Date.now() - callStartedAt) / 1000);
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    callTimer.textContent = `${mm}:${ss}`;
  }, 1000);
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  callTimer.classList.remove('visible');
}

function setUiState(status) {
  statusDot.className = 'dot';
  voiceOrb.className = 'voice-stage';

  switch (status) {
    case 'connecting':
      statusText.textContent = 'Connecting...';
      statusDot.classList.add('connecting');
      voiceOrb.classList.add('thinking');
      orbCaption.textContent = 'Connecting to Mia...';
      startBtn.disabled = true;
      muteBtn.disabled = true;
      endBtn.disabled = false;
      break;
    case 'listening':
      statusText.textContent = 'Listening';
      statusDot.classList.add('active');
      voiceOrb.classList.add('listening');
      orbCaption.textContent = 'Mia is listening — speak naturally';
      startBtn.disabled = true;
      muteBtn.disabled = false;
      endBtn.disabled = false;
      if (!timerInterval) startTimer();
      break;
    case 'speaking':
      statusText.textContent = 'Mia Speaking';
      statusDot.classList.add('speaking');
      voiceOrb.classList.add('speaking');
      orbCaption.textContent = 'Mia is speaking...';
      startBtn.disabled = true;
      muteBtn.disabled = false;
      endBtn.disabled = false;
      if (!timerInterval) startTimer();
      break;
    case 'thinking':
      statusText.textContent = 'Thinking...';
      statusDot.classList.add('connecting');
      voiceOrb.classList.add('thinking');
      orbCaption.textContent = 'Checking your request...';
      startBtn.disabled = true;
      muteBtn.disabled = false;
      endBtn.disabled = false;
      break;
    default:
      statusText.textContent = 'Ready';
      orbCaption.textContent = 'Tap "Talk to Mia" to begin a live voice session';
      startBtn.disabled = false;
      muteBtn.disabled = true;
      endBtn.disabled = true;
      isMuted = false;
      muteBtn.textContent = 'Mute';
      stopTimer();
      break;
  }
}

function renderTranscripts(transcripts) {
  if (!transcripts || transcripts.length === 0) return;
  transcriptFeed.innerHTML = '';
  for (const entry of transcripts) {
    if (!entry.text) continue;
    const div = document.createElement('div');
    div.className = `msg ${entry.speaker === 'user' ? 'user' : 'agent'}`;
    div.textContent = entry.text;
    transcriptFeed.appendChild(div);
  }
  transcriptFeed.scrollTop = transcriptFeed.scrollHeight;
}

async function startCall() {
  setUiState('connecting');
  try {
    const res = await fetch('/api/calls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerName: customerNameInput.value })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to start call');
    }

    session = new UltravoxSession();
    session.addEventListener('status', () => {
      setUiState(session.status);
    });
    session.addEventListener('transcripts', () => {
      renderTranscripts(session.transcripts);
    });

    session.joinCall(data.joinUrl);
  } catch (err) {
    setUiState('disconnected');
    orbCaption.textContent = `Error: ${err.message}`;
  }
}

async function endCall() {
  if (session) {
    await session.leaveCall();
    session = null;
  }
  setUiState('disconnected');
}

function toggleMute() {
  if (!session) return;
  isMuted = !isMuted;
  if (isMuted) {
    session.muteMic();
    muteBtn.textContent = 'Unmute';
  } else {
    session.unmuteMic();
    muteBtn.textContent = 'Mute';
  }
}

startBtn.addEventListener('click', startCall);
endBtn.addEventListener('click', endCall);
muteBtn.addEventListener('click', toggleMute);
clearBtn.addEventListener('click', () => {
  transcriptFeed.innerHTML = '<p class="empty-state">Your live conversation with Mia will appear here.</p>';
});

fetch('/api/health')
  .then((r) => r.json())
  .then((info) => {
    if (info.brandName) brandTitle.textContent = info.brandName.toUpperCase();
    if (!info.agentConfigured) {
      orbCaption.textContent = 'Warning: Set ULTRAVOX_API_KEY and ULTRAVOX_AGENT_ID in .env';
    }
  })
  .catch(() => { });
