A sophisticated, AI-powered media tracking application built to help you log TV shows, movies, and podcasts. Move beyond static lists with voice-to-text journaling, live TMDB metadata integration, and a smart "Mood Matcher" recommendation engine.

✨ Features

🎙️ Multimodal Input: Log your thoughts using your voice. Uses the Web Speech API to transcribe your reviews and summaries in real-time.

🖼️ Smart Metadata (TMDB): Automatically fetches posters, genre information, and plot summaries just by typing a title.

📅 New Season Alerts: The app compares your "Last Watched" season against live data from The Movie Database. If a new season is released, you'll see a notification badge automatically.

🧠 AI Mood Matcher: Can't decide what to watch? Tell the app how you're feeling (Excited, Relaxed, etc.), and it will use Google Gemini to suggest titles based on your highest-rated genres.

📱 Fully Responsive: Designed with Tailwind CSS to look great on desktop and mobile—perfect for logging shows while on the couch.

☁️ Live Sync: Powered by Firebase/Firestore for real-time data persistence across devices.

🛠️ Tech Stack

Frontend: React (Hooks, Context)

Styling: Tailwind CSS

Database & Auth: Firebase (Firestore & Anonymous Auth)

APIs: -   TMDB API (Metadata & Posters)

Google Gemini API (AI Suggestions)

Web Speech API (Voice-to-Text)

Icons: Lucide React

🚀 Getting Started

Prerequisites

A TMDB API Key.

A Google AI Studio Key (for Gemini features).

A Firebase Project.

Installation & Setup

Clone the repository:

git clone [https://github.com/YOUR_USERNAME/media-journal.git](https://github.com/YOUR_USERNAME/media-journal.git)
cd media-journal


Configuration:
The app expects a __firebase_config object and a __app_id. If running locally, ensure you initialize Firebase with your credentials:

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "...",
  appId: "..."
};


Environment Secrets:
Add your API keys to the app's settings or environment variables:

TMDB_API_KEY: Found in TMDB settings.

GEMINI_API_KEY: Found in Google AI Studio.

📖 Usage

Add Media: Click "Add Media," type a title, and click the search icon to fetch the thumbnail.

Voice Review: Click the microphone icon to dictate your thoughts about the episode or movie.

Check for Updates: TV show cards will automatically display a green badge if TMDB reports a newer season than the one you've logged.

Find New Content: Use the "Mood Matcher" sidebar to get AI-generated recommendations based on your unique watch history.

🤝 Contributing

Contributions are welcome! If you have ideas for new features (like a shared watchlist or Spotify podcast integration), feel free to fork the repo and submit a pull request.

📜 License

Distributed under the MIT License. See LICENSE for more information.
