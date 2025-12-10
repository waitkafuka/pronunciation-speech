const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const sdk = require('microsoft-cognitiveservices-speech-sdk');
const fs = require('fs');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Configure multer for audio file uploads
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// Example sentences for practice
const sentences = [
  {
    id: 1,
    text: "Hello, how are you today?",
    difficulty: "easy",
    category: "greeting"
  },
  {
    id: 2,
    text: "The quick brown fox jumps over the lazy dog.",
    difficulty: "medium",
    category: "pangram"
  },
  {
    id: 3,
    text: "She sells seashells by the seashore.",
    difficulty: "hard",
    category: "tongue twister"
  },
  {
    id: 4,
    text: "I would like to order a cup of coffee, please.",
    difficulty: "easy",
    category: "daily conversation"
  },
  {
    id: 5,
    text: "The weather forecast predicts rain tomorrow afternoon.",
    difficulty: "medium",
    category: "weather"
  },
  {
    id: 6,
    text: "Could you please repeat that more slowly?",
    difficulty: "easy",
    category: "request"
  },
  {
    id: 7,
    text: "Technology has transformed the way we communicate with each other.",
    difficulty: "medium",
    category: "technology"
  },
  {
    id: 8,
    text: "Peter Piper picked a peck of pickled peppers.",
    difficulty: "hard",
    category: "tongue twister"
  }
];

// Get all sentences
app.get('/api/sentences', (req, res) => {
  res.json(sentences);
});

// Get a random sentence
app.get('/api/sentences/random', (req, res) => {
  const randomIndex = Math.floor(Math.random() * sentences.length);
  res.json(sentences[randomIndex]);
});

// Get sentence by ID
app.get('/api/sentences/:id', (req, res) => {
  const sentence = sentences.find(s => s.id === parseInt(req.params.id));
  if (sentence) {
    res.json(sentence);
  } else {
    res.status(404).json({ error: 'Sentence not found' });
  }
});

// Pronunciation assessment endpoint
app.post('/api/assess', upload.single('audio'), async (req, res) => {
  try {
    const { referenceText } = req.body;
    const audioBuffer = req.file?.buffer;

    if (!audioBuffer) {
      return res.status(400).json({ error: 'No audio file provided' });
    }

    if (!referenceText) {
      return res.status(400).json({ error: 'No reference text provided' });
    }

    const subscriptionKey = process.env.AZURE_SPEECH_KEY;
    const serviceRegion = process.env.AZURE_SPEECH_REGION;

    if (!subscriptionKey || !serviceRegion) {
      return res.status(500).json({
        error: 'Azure Speech credentials not configured',
        message: 'Please set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env file'
      });
    }

    // Create speech config
    const speechConfig = sdk.SpeechConfig.fromSubscription(subscriptionKey, serviceRegion);
    speechConfig.speechRecognitionLanguage = 'en-US';

    // Create audio config from buffer
    const audioFormat = sdk.AudioStreamFormat.getWaveFormatPCM(16000, 16, 1);
    const pushStream = sdk.AudioInputStream.createPushStream(audioFormat);
    pushStream.write(audioBuffer);
    pushStream.close();
    const audioConfig = sdk.AudioConfig.fromStreamInput(pushStream);

    // Create pronunciation assessment config
    const pronunciationConfig = new sdk.PronunciationAssessmentConfig(
      referenceText,
      sdk.PronunciationAssessmentGradingSystem.HundredMark,
      sdk.PronunciationAssessmentGranularity.Phoneme,
      true // enableMiscue
    );

    // Enable prosody assessment
    pronunciationConfig.enableProsodyAssessment = true;

    // Create speech recognizer
    const recognizer = new sdk.SpeechRecognizer(speechConfig, audioConfig);
    pronunciationConfig.applyTo(recognizer);

    // Perform recognition
    const result = await new Promise((resolve, reject) => {
      recognizer.recognizeOnceAsync(
        (result) => {
          recognizer.close();
          resolve(result);
        },
        (error) => {
          recognizer.close();
          reject(error);
        }
      );
    });

    if (result.reason === sdk.ResultReason.RecognizedSpeech) {
      // Get pronunciation assessment result
      const pronunciationResult = sdk.PronunciationAssessmentResult.fromResult(result);

      // Get detailed JSON result
      const jsonResult = result.properties.getProperty(
        sdk.PropertyId.SpeechServiceResponse_JsonResult
      );

      let detailedResult = null;
      try {
        detailedResult = JSON.parse(jsonResult);
      } catch (e) {
        console.error('Failed to parse JSON result:', e);
      }

      // Generate feedback based on scores
      const feedback = generateFeedback(pronunciationResult, detailedResult);

      res.json({
        success: true,
        recognizedText: result.text,
        scores: {
          accuracyScore: pronunciationResult.accuracyScore,
          fluencyScore: pronunciationResult.fluencyScore,
          completenessScore: pronunciationResult.completenessScore,
          pronunciationScore: pronunciationResult.pronunciationScore,
          prosodyScore: pronunciationResult.prosodyScore || null
        },
        feedback: feedback,
        detailedResult: detailedResult
      });
    } else if (result.reason === sdk.ResultReason.NoMatch) {
      res.json({
        success: false,
        error: 'No speech recognized',
        message: 'Please try speaking more clearly or closer to the microphone'
      });
    } else {
      res.json({
        success: false,
        error: 'Recognition failed',
        reason: result.reason
      });
    }
  } catch (error) {
    console.error('Assessment error:', error);
    res.status(500).json({
      error: 'Assessment failed',
      message: error.message
    });
  }
});

// Generate feedback based on pronunciation assessment results
function generateFeedback(result, detailedResult) {
  const feedback = {
    overall: '',
    suggestions: [],
    wordDetails: []
  };

  const pronScore = result.pronunciationScore;

  // Overall feedback
  if (pronScore >= 90) {
    feedback.overall = 'Excellent! Your pronunciation is very accurate.';
  } else if (pronScore >= 75) {
    feedback.overall = 'Good job! Your pronunciation is clear with minor issues.';
  } else if (pronScore >= 60) {
    feedback.overall = 'Not bad! There are some areas that need improvement.';
  } else {
    feedback.overall = 'Keep practicing! Focus on pronouncing each word clearly.';
  }

  // Specific suggestions based on scores
  if (result.accuracyScore < 80) {
    feedback.suggestions.push('Focus on pronouncing each sound more precisely.');
  }
  if (result.fluencyScore < 80) {
    feedback.suggestions.push('Try to speak more smoothly without too many pauses.');
  }
  if (result.completenessScore < 80) {
    feedback.suggestions.push('Make sure to say all the words in the sentence.');
  }
  if (result.prosodyScore && result.prosodyScore < 80) {
    feedback.suggestions.push('Work on your intonation and rhythm for more natural speech.');
  }

  // Extract word-level details
  if (detailedResult?.NBest?.[0]?.Words) {
    const words = detailedResult.NBest[0].Words;
    words.forEach(word => {
      const wordInfo = {
        word: word.Word,
        accuracyScore: word.PronunciationAssessment?.AccuracyScore,
        errorType: word.PronunciationAssessment?.ErrorType
      };

      if (wordInfo.errorType && wordInfo.errorType !== 'None') {
        feedback.suggestions.push(`Word "${word.Word}": ${getErrorTypeMessage(wordInfo.errorType)}`);
      } else if (wordInfo.accuracyScore < 60) {
        feedback.suggestions.push(`Practice the pronunciation of "${word.Word}" more carefully.`);
      }

      feedback.wordDetails.push(wordInfo);
    });
  }

  return feedback;
}

// Get human-readable error type message
function getErrorTypeMessage(errorType) {
  const messages = {
    'Omission': 'This word was not pronounced.',
    'Insertion': 'An extra word was inserted here.',
    'Mispronunciation': 'This word was mispronounced.',
    'UnexpectedBreak': 'There was an unexpected pause before this word.',
    'MissingBreak': 'A pause was expected before this word.',
    'Monotone': 'Try adding more intonation variation.'
  };
  return messages[errorType] || errorType;
}

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log('Make sure to set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env file');
});
