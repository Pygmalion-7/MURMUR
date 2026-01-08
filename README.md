# MURMUR: Supporting Awareness of Participation in Small-Group Online Discussions

## Project Introduction

This is an online collaboration system that currently **supports cross-network real-time transcription, text chat, note synchronization, and other features**.  
The current version **does not provide cross-network real-time voice and video calls by default**; if you need to enable this feature, you need to properly configure WebRTC (including a stable and available TURN server).

## Project Structure

```
Collab_demo/
├── client/          # Frontend application (React + Vite)
│   ├── src/         # Source code
│   ├── dist/        # Build output (ignored)
│   └── package.json
├── server/          # Backend service (Node.js + Express + Socket.io)
│   ├── index.js     # Server entry point
│   └── package.json
├── demo/            # Demo version
├── UI elements/     # UI resource files (SVG icons, etc.)
└── README.md        # Project documentation
```

## Tech Stack

### Frontend
- **React 18** - UI framework
- **Vite** - Build tool
- **Socket.io Client** - WebSocket communication
- **WebRTC (Optional)** - For cross-network audio/video communication (currently not enabled for cross-network calls by default)
- **Google Web Speech API** - Speech recognition (browser native API, for real-time transcription)
- **D3.js / WordCloud** - Data visualization (word cloud)
- **Simple Peer** - WebRTC wrapper

### Backend
- **Node.js** - Runtime environment
- **Express** - Web framework
- **Socket.io** - WebSocket server
- **FFmpeg** - Audio/video processing

## Installation and Running

### Prerequisites
- Node.js (recommended v18 or higher)
- npm or yarn
- FFmpeg (required for backend audio/video processing)

### 1. Clone the Project

```bash
git clone https://github.com/your-username/Collab_demo.git
cd Collab_demo
```

### 2. Install Dependencies

#### Install Server Dependencies
```bash
cd server
npm install
```

#### Install Client Dependencies
```bash
cd client
npm install
```

### 3. Configure Environment Variables

#### Server Environment Variables (`server/.env`)

Server environment variables are optional. If not configured, default values will be used. To customize, create a `server/.env` file:

```env
# Server port (optional, default 4100)
PORT=4100

# Socket.io CORS configuration (optional)
CORS_ORIGIN=http://localhost:5173
```

#### Client Environment Variables (`client/.env`)

Create a `client/.env` file with the following variables:

```env
# TURN server configuration (for WebRTC NAT traversal)
VITE_TURN_SERVER_URL=turn:your-turn-server.com:80
VITE_TURN_USERNAME=your-username
VITE_TURN_PASSWORD=your-password

# Socket.io server address (optional, default http://localhost:4100)
VITE_SOCKET_URL=http://localhost:4100
```

### 4. Run the Project

Using Batch Files (Windows)

The project provides three batch files that can be run by double-clicking:

1. **Start Server** - Double-click `start_server.bat`
   - Automatically checks and installs dependencies (if needed)
   - Automatically builds the frontend
   - Starts the server at `http://localhost:4100`
   - The server also hosts frontend static files and can be accessed directly

2. **Start ngrok Tunnel** (for remote access)
   - After starting the server, double-click `start_ngrok.bat`
   - Creates a public tunnel that exposes local port 4100 to the internet
   - ngrok will display an HTTPS link (e.g., `https://xxxx-xx-xx-xx-xx.ngrok-free.app`)
   - Other remote users can access your server through this link

3. **Start Demo Mode**
   - Double-click `start_demo.bat`
   - Starts an independent frontend development server at `http://localhost:5173`
   - This mode is for administrators to view interface effects, send messages, and view all features

**Usage Workflow:**
- Local run: Double-click `start_server.bat`, then access `http://localhost:4100`
- Remote access: First run `start_server.bat`, then run `start_ngrok.bat`, and share the ngrok-provided link with other users
- Demo: Run `start_demo.bat` to view the complete interface effects


## Features

- Cross-network real-time text chat
- Cross-network real-time transcription (speech-to-text) broadcast
- Cross-network note synchronization
- Word cloud visualization
- Emoji reactions
- Screen sharing (in supported browsers and network environments)
- Participation visualization bubbles
- Adaptive prompts based on team participation
- Cross-network real-time voice and video calls: **Not guaranteed to work by default in the current version**. For stable use, additional configuration of WebRTC and a reliable TURN server is required.

## Development

### Build Production Version

```bash
# Build client
cd client
npm run build

# Build output is in client/dist/ directory
```

### Preview Production Build

```bash
cd client
npm run preview
```

## Configuration

### TURN Server (only needed when enabling real-time voice/video calls)

If you want to stably use the **real-time voice and video call** feature across different network environments, you must:

1. Properly configure `iceServers` in the WebRTC connection (including STUN + TURN)
2. Prepare a stable and available TURN server, for example:
   - Use public TURN services (such as Metered.ca and other third-party services)
   - Self-host a TURN server (using coturn)
3. Configure the following in `client/.env`:
   - `VITE_TURN_SERVER_URL`
   - `VITE_TURN_USERNAME`
   - `VITE_TURN_PASSWORD`

If you only use features like **cross-network transcription, chat, and note synchronization**, you can run the project without TURN, but real-time voice and video calls may be unstable or unavailable across different networks.

### Speech Recognition (Real-time Transcription)

The project uses **Google Web Speech API** (browser native API) to implement real-time speech transcription.

**Features:**
- No API key configuration required
- No backend service support required
- Runs entirely in the browser
- Requires network connection (recognition is performed in the cloud)
- Browser compatibility: Chrome, Edge, Safari (iOS 14.5+)

**Usage:**
- Transcription automatically starts when the user enables the microphone
- Recognition results are broadcast in real-time to all users in the room
- Supports multiple languages including Chinese (zh-CN)
- Recognition results are displayed in the transcription panel


## Contact

zengzhihan1@gmail.com


