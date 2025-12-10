# Pronunciation Assessment Application

A web application for practicing English pronunciation with real-time feedback using Azure Speech Services.

## Features

- Random example sentences for practice
- Real-time audio recording with visualization
- Pronunciation assessment with multiple scores:
  - Overall pronunciation score
  - Accuracy score
  - Fluency score
  - Completeness score
- Detailed feedback and suggestions
- Word-by-word analysis

## Prerequisites

- Node.js 16+
- Azure Speech Service subscription

## Setup

### 1. Create Azure Speech Resource

1. Go to [Azure Portal](https://portal.azure.com)
2. Create a new "Speech" resource
3. Once created, go to "Keys and Endpoint"
4. Copy one of the keys and note the region

### 2. Configure Environment

```bash
# Copy the example env file
cp .env.example .env

# Edit .env and add your Azure credentials
AZURE_SPEECH_KEY=your_key_here
AZURE_SPEECH_REGION=eastus  # or your region
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Run the Application

```bash
# Development mode with auto-reload
npm run dev

# Production mode
npm start
```

### 5. Access the Application

Open http://localhost:3000 in your browser.

## Usage

1. A random sentence will be displayed
2. Click "Start Recording" and read the sentence aloud
3. Click "Stop Recording" when finished
4. View your pronunciation assessment results
5. Click "New Sentence" to practice with another sentence

## Project Structure

```
pronunciation-speech/
├── server/
│   └── index.js        # Express server with Azure Speech SDK
├── public/
│   ├── index.html      # Main HTML page
│   ├── styles.css      # Styles
│   └── app.js          # Frontend JavaScript
├── .env.example        # Environment template
├── .gitignore
├── package.json
└── README.md
```

## API Endpoints

- `GET /api/sentences` - Get all practice sentences
- `GET /api/sentences/random` - Get a random sentence
- `GET /api/sentences/:id` - Get sentence by ID
- `POST /api/assess` - Assess pronunciation (multipart form with audio file)

## Technologies

- **Backend**: Node.js, Express
- **Frontend**: Vanilla JavaScript, HTML5, CSS3
- **Speech**: Azure Cognitive Services Speech SDK
- **Audio**: Web Audio API, MediaRecorder API

## License

MIT
