// DOM Elements
const sentenceText = document.getElementById('sentenceText');
const difficultyBadge = document.getElementById('difficultyBadge');
const categoryBadge = document.getElementById('categoryBadge');
const newSentenceBtn = document.getElementById('newSentenceBtn');
const recordBtn = document.getElementById('recordBtn');
const recordBtnText = document.getElementById('recordBtnText');
const recordingStatus = document.getElementById('recordingStatus');
const resultsSection = document.getElementById('resultsSection');
const loadingOverlay = document.getElementById('loadingOverlay');
const visualizerCanvas = document.getElementById('visualizerCanvas');

// Score elements
const pronunciationScore = document.getElementById('pronunciationScore');
const accuracyScore = document.getElementById('accuracyScore');
const fluencyScore = document.getElementById('fluencyScore');
const completenessScore = document.getElementById('completenessScore');
const recognizedText = document.getElementById('recognizedText');
const overallFeedback = document.getElementById('overallFeedback');
const suggestionsList = document.getElementById('suggestionsList');
const wordDetails = document.getElementById('wordDetails');

// State
let currentSentence = null;
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;
let audioContext = null;
let analyser = null;
let animationId = null;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  loadRandomSentence();
  setupEventListeners();
});

function setupEventListeners() {
  newSentenceBtn.addEventListener('click', loadRandomSentence);
  recordBtn.addEventListener('click', toggleRecording);
}

// Load a random sentence
async function loadRandomSentence() {
  try {
    const response = await fetch('/api/sentences/random');
    const sentence = await response.json();
    currentSentence = sentence;
    displaySentence(sentence);
    // Hide results when getting a new sentence
    resultsSection.style.display = 'none';
  } catch (error) {
    console.error('Failed to load sentence:', error);
    sentenceText.textContent = 'Failed to load sentence. Please refresh the page.';
  }
}

function displaySentence(sentence) {
  sentenceText.textContent = sentence.text;

  difficultyBadge.textContent = sentence.difficulty;
  difficultyBadge.className = `difficulty-badge ${sentence.difficulty}`;

  categoryBadge.textContent = sentence.category;
}

// Recording functions
async function toggleRecording() {
  if (isRecording) {
    stopRecording();
  } else {
    await startRecording();
  }
}

async function startRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        sampleRate: 16000,
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true
      }
    });

    // Setup audio visualization
    setupAudioVisualization(stream);

    // Create MediaRecorder
    mediaRecorder = new MediaRecorder(stream, {
      mimeType: 'audio/webm;codecs=opus'
    });

    audioChunks = [];

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        audioChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = async () => {
      // Stop visualization
      stopAudioVisualization();

      // Stop all tracks
      stream.getTracks().forEach(track => track.stop());

      // Create blob and convert to WAV
      const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });

      // Convert to WAV format for Azure Speech SDK
      const wavBlob = await convertToWav(audioBlob);

      // Send for assessment
      await assessPronunciation(wavBlob);
    };

    // Start recording
    mediaRecorder.start(100);
    isRecording = true;

    // Update UI
    recordBtn.classList.add('recording');
    recordBtnText.textContent = 'Stop Recording';
    recordingStatus.textContent = 'Recording... Speak now!';

  } catch (error) {
    console.error('Failed to start recording:', error);
    recordingStatus.textContent = 'Failed to access microphone. Please allow microphone access.';
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }

  isRecording = false;
  recordBtn.classList.remove('recording');
  recordBtnText.textContent = 'Start Recording';
  recordingStatus.textContent = 'Processing...';
}

// Audio visualization
function setupAudioVisualization(stream) {
  audioContext = new (window.AudioContext || window.webkitAudioContext)();
  analyser = audioContext.createAnalyser();
  const source = audioContext.createMediaStreamSource(stream);
  source.connect(analyser);

  analyser.fftSize = 256;
  const bufferLength = analyser.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);

  const canvas = visualizerCanvas;
  const ctx = canvas.getContext('2d');
  const width = canvas.width = canvas.offsetWidth * window.devicePixelRatio;
  const height = canvas.height = canvas.offsetHeight * window.devicePixelRatio;

  function draw() {
    animationId = requestAnimationFrame(draw);

    analyser.getByteFrequencyData(dataArray);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    const barWidth = (width / bufferLength) * 2.5;
    let x = 0;

    for (let i = 0; i < bufferLength; i++) {
      const barHeight = (dataArray[i] / 255) * height;

      const gradient = ctx.createLinearGradient(0, height - barHeight, 0, height);
      gradient.addColorStop(0, '#4f46e5');
      gradient.addColorStop(1, '#7c3aed');

      ctx.fillStyle = gradient;
      ctx.fillRect(x, height - barHeight, barWidth, barHeight);

      x += barWidth + 1;
    }
  }

  draw();
}

function stopAudioVisualization() {
  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
  if (audioContext) {
    audioContext.close();
    audioContext = null;
  }

  // Clear canvas
  const ctx = visualizerCanvas.getContext('2d');
  ctx.clearRect(0, 0, visualizerCanvas.width, visualizerCanvas.height);
}

// Convert audio blob to WAV format
async function convertToWav(audioBlob) {
  const audioContext = new (window.AudioContext || window.webkitAudioContext)({
    sampleRate: 16000
  });

  const arrayBuffer = await audioBlob.arrayBuffer();
  const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

  // Convert to mono 16-bit PCM WAV
  const numberOfChannels = 1;
  const sampleRate = 16000;
  const bitsPerSample = 16;

  // Resample if necessary
  const offlineContext = new OfflineAudioContext(
    numberOfChannels,
    audioBuffer.duration * sampleRate,
    sampleRate
  );

  const source = offlineContext.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineContext.destination);
  source.start(0);

  const renderedBuffer = await offlineContext.startRendering();
  const channelData = renderedBuffer.getChannelData(0);

  // Create WAV file
  const wavBuffer = createWavBuffer(channelData, sampleRate, bitsPerSample);

  audioContext.close();

  return new Blob([wavBuffer], { type: 'audio/wav' });
}

function createWavBuffer(samples, sampleRate, bitsPerSample) {
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  // RIFF header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');

  // fmt chunk
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // chunk size
  view.setUint16(20, 1, true); // audio format (PCM)
  view.setUint16(22, 1, true); // number of channels
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data chunk
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  // Write samples
  const offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    const value = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    view.setInt16(offset + i * 2, value, true);
  }

  return buffer;
}

function writeString(view, offset, string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

// Send audio for assessment
async function assessPronunciation(audioBlob) {
  loadingOverlay.style.display = 'flex';

  try {
    const formData = new FormData();
    formData.append('audio', audioBlob, 'recording.wav');
    formData.append('referenceText', currentSentence.text);

    const response = await fetch('/api/assess', {
      method: 'POST',
      body: formData
    });

    const result = await response.json();

    if (result.success) {
      displayResults(result);
    } else {
      recordingStatus.textContent = result.message || 'Assessment failed. Please try again.';
      resultsSection.style.display = 'none';
    }
  } catch (error) {
    console.error('Assessment error:', error);
    recordingStatus.textContent = 'Failed to assess pronunciation. Please try again.';
  } finally {
    loadingOverlay.style.display = 'none';
    recordingStatus.textContent = 'Press the button and read the sentence aloud';
  }
}

// Display results
function displayResults(result) {
  resultsSection.style.display = 'block';

  // Scroll to results
  resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

  // Display recognized text
  recognizedText.textContent = `You said: "${result.recognizedText}"`;

  // Display scores with colors
  setScoreWithColor(pronunciationScore, result.scores.pronunciationScore);
  setScoreWithColor(accuracyScore, result.scores.accuracyScore);
  setScoreWithColor(fluencyScore, result.scores.fluencyScore);
  setScoreWithColor(completenessScore, result.scores.completenessScore);

  // Display feedback
  overallFeedback.textContent = result.feedback.overall;

  // Display suggestions
  suggestionsList.innerHTML = '';
  result.feedback.suggestions.forEach(suggestion => {
    const li = document.createElement('li');
    li.textContent = suggestion;
    suggestionsList.appendChild(li);
  });

  // Display word details
  wordDetails.innerHTML = '';
  if (result.feedback.wordDetails) {
    result.feedback.wordDetails.forEach(word => {
      const chip = document.createElement('span');
      chip.className = `word-chip ${getScoreClass(word.accuracyScore)}`;

      if (word.errorType && word.errorType !== 'None') {
        chip.classList.add('error');
      }

      chip.innerHTML = `
        <span class="word-text">${word.word}</span>
        <span class="word-score">${word.accuracyScore !== undefined ? Math.round(word.accuracyScore) : '--'}</span>
      `;

      wordDetails.appendChild(chip);
    });
  }
}

function setScoreWithColor(element, score) {
  const roundedScore = score !== null && score !== undefined ? Math.round(score) : '--';
  element.textContent = roundedScore;
  element.className = 'score-value ' + getScoreClass(score);
}

function getScoreClass(score) {
  if (score === null || score === undefined) return '';
  if (score >= 90) return 'excellent';
  if (score >= 75) return 'good';
  if (score >= 60) return 'fair';
  return 'poor';
}
