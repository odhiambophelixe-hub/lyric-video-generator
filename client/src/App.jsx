import { useState, useRef } from "react";
import "./App.css";

function App() {
  const [song, setSong] = useState(null);
  const [lyrics, setLyrics] = useState("");
  const [style, setStyle] = useState("Modern");
  const [background, setBackground] = useState("Gradient");
  const [animation, setAnimation] = useState("Fade");
  const [analysisResult, setAnalysisResult] = useState(null);
  const [energyResult, setEnergyResult] = useState(null);
  const [generatedVideo, setGeneratedVideo] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isAnalyzingEnergy, setIsAnalyzingEnergy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef(null);

  function handleSongUpload(event) {
    const selectedSong = event.target.files[0];
    if (selectedSong) {
      setSong(selectedSong);
      setUploadProgress(100);
      // Clear previous results
      setGeneratedVideo(null);
    }
  }

  function clearSong() {
    setSong(null);
    setUploadProgress(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function analyzeAudio() {
    if (!song) {
      alert("Please choose an audio file first.");
      return;
    }

    setIsAnalyzing(true);
    setAnalysisResult(null);

    const formData = new FormData();
    formData.append("song", song);

    console.log("Sending audio for analysis...");

    fetch("http://localhost:5000/api/analyze-audio", {
      method: "POST",
      body: formData
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        console.log("Audio analysis result:", data);

        if (data.success) {
          setAnalysisResult(data);
          // Show a more friendly message
          const message = `✅ Audio Analysis Complete!\n\n` +
            `📊 Silence regions detected: ${data.silenceRegions.length}\n` +
            `⏱️ Total duration: ${data.silenceRegions.reduce((sum, r) => sum + (r.end - r.start), 0).toFixed(2)}s of silence\n\n` +
            `Check the console for detailed results.`;
          alert(message);
        } else {
          throw new Error(data.message || "Audio analysis failed.");
        }
      })
      .catch((error) => {
        console.error("Audio analysis failed:", error);
        alert(`❌ Audio analysis failed:\n${error.message}`);
      })
      .finally(() => {
        setIsAnalyzing(false);
      });
  }

  function analyzeEnergy() {
    if (!song) {
      alert("Please choose an audio file first.");
      return;
    }

    setIsAnalyzingEnergy(true);
    setEnergyResult(null);

    const formData = new FormData();
    formData.append("song", song);

    console.log("Sending audio for energy analysis...");

    fetch("http://localhost:5000/api/analyze-energy", {
      method: "POST",
      body: formData
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        console.log("Audio energy result:", data);

        if (data.success) {
          setEnergyResult(data);
          const avgEnergy = data.averageEnergy ? data.averageEnergy.toFixed(2) : "N/A";
          const message = `✅ Audio Energy Analysis Complete!\n\n` +
            `📊 Total samples: ${data.totalSamples}\n` +
            `📈 Average energy: ${avgEnergy} dB\n` +
            `🔊 Active regions: ${data.activeRegions?.length || 0}\n\n` +
            `Check the console for detailed results.`;
          alert(message);
        } else {
          throw new Error(data.message || "Audio energy analysis failed.");
        }
      })
      .catch((error) => {
        console.error("Audio energy analysis failed:", error);
        alert(`❌ Audio energy analysis failed:\n${error.message}`);
      })
      .finally(() => {
        setIsAnalyzingEnergy(false);
      });
  }

  function generateVideo() {
    if (!song) {
      alert("Please choose an audio file first.");
      return;
    }

    if (!lyrics.trim()) {
      alert("Please enter some lyrics first.");
      return;
    }

    setIsGenerating(true);
    setGeneratedVideo(null);

    const formData = new FormData();
    formData.append("song", song);
    formData.append("lyrics", lyrics);
    formData.append("style", style);
    formData.append("background", background);
    formData.append("animation", animation);

    console.log("Generating lyric video...");

    fetch("http://localhost:5000/api/generate", {
      method: "POST",
      body: formData,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        console.log("Generation response:", data);

        if (data.success) {
          setGeneratedVideo(data);
          alert(`✅ ${data.message}\n\n🎬 ${data.fileName}`);
        } else {
          throw new Error(data.message || "Video generation failed.");
        }
      })
      .catch((error) => {
        console.error("Generation failed:", error);
        alert(`❌ Video generation failed:\n${error.message}\n\nMake sure the backend server is running.`);
      })
      .finally(() => {
        setIsGenerating(false);
      });
  }

  return (
    <div className="app">
      <header className="header">
        <div className="logo">
          <span className="logo-icon">♫</span>
          <span>LYRICFORGE</span>
        </div>
        <div className="status">
          <span className="status-dot"></span>
          {isGenerating ? "Generating..." : "Media Engine Ready"}
        </div>
      </header>

      <main className="main">
        <section className="hero">
          <p className="eyebrow">AI-POWERED LYRIC VIDEO CREATOR</p>
          <h1>
            Turn Music Into
            <span> Visual Lyrics.</span>
          </h1>
          <p className="subtitle">
            Upload your song, add lyrics, choose a style,
            and create your lyric video.
          </p>
        </section>

        <section className="workspace">
          <div className="card upload-card">
            <h2>🎵 Upload Song</h2>
            <label className="upload-area">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleSongUpload}
              />
              <div className="upload-icon">↑</div>
              <strong>
                {song ? song.name : "Choose an audio file"}
              </strong>
              <span>
                MP3, WAV, M4A and other audio formats
              </span>
              {song && (
                <div style={{ marginTop: "10px", fontSize: "0.8rem", color: "#22c55e" }}>
                  ✅ {Math.round(song.size / 1024)} KB loaded
                  <button
                    onClick={clearSong}
                    style={{
                      marginLeft: "10px",
                      background: "transparent",
                      border: "1px solid #ff4444",
                      color: "#ff4444",
                      padding: "2px 8px",
                      borderRadius: "4px"
                    }}
                  >
                    ✕
                  </button>
                </div>
              )}
            </label>
          </div>

          <div className="card lyrics-card">
            <h2>📝 Lyrics</h2>
            <textarea
              placeholder={`Paste or type your lyrics here...

Example:

I can feel the rhythm in the night
Every word is coming alive`}
              value={lyrics}
              onChange={(event) => setLyrics(event.target.value)}
            />
            <div className="lyrics-footer">
              <span>{lyrics.length} characters • {lyrics.split("\n").filter(Boolean).length} lines</span>
              <button
                className="clear-button"
                onClick={() => setLyrics("")}
              >
                Clear
              </button>
            </div>
          </div>
        </section>

        <section className="settings">
          <div className="card setting-card">
            <label>🎨 Lyric Style</label>
            <select
              value={style}
              onChange={(event) => setStyle(event.target.value)}
            >
              <option>Modern</option>
              <option>Minimal</option>
              <option>Neon</option>
              <option>Bold</option>
              <option>Karaoke</option>
              <option>Cinematic</option>
            </select>
          </div>

          <div className="card setting-card">
            <label>🖼️ Background</label>
            <select
              value={background}
              onChange={(event) => setBackground(event.target.value)}
            >
              <option>Gradient</option>
              <option>Solid Color</option>
              <option>Image</option>
              <option>Video</option>
              <option>Animated</option>
            </select>
          </div>

          <div className="card setting-card">
            <label>✨ Animation</label>
            <select
              value={animation}
              onChange={(event) => setAnimation(event.target.value)}
            >
              <option>Fade</option>
              <option>Slide Up</option>
              <option>Slide Down</option>
              <option>Zoom</option>
              <option>Pop</option>
              <option>Typewriter</option>
            </select>
          </div>
        </section>

        <section className="preview card">
          <div className="preview-header">
            <div>
              <p className="eyebrow">LIVE CONCEPT</p>
              <h2>Video Preview</h2>
            </div>
            <span className="resolution">1920 × 1080</span>
          </div>

          <div
            className={`video-preview ${background
              .toLowerCase()
              .replace(" ", "-")}`}
          >
            <div
              className={`preview-lyrics animation-${animation
                .toLowerCase()
                .replace(" ", "-")}`}
            >
              {lyrics
                ? lyrics.split("\n").filter(Boolean)[0]
                : "Your lyrics will appear here"}
            </div>
          </div>
        </section>

        {/* Video Output Section */}
        {generatedVideo && (
          <section className="card" style={{ marginTop: "20px" }}>
            <div className="preview-header">
              <h2>🎬 Generated Video</h2>
              <div>
                <a
                  href={generatedVideo.videoUrl}
                  download
                  className="resolution"
                  style={{ textDecoration: "none", marginRight: "10px" }}
                >
                  ⬇️ Download
                </a>
                <button
                  onClick={() => setGeneratedVideo(null)}
                  className="resolution"
                  style={{ background: "#ff4444", border: "none", color: "white" }}
                >
                  ✕ Close
                </button>
              </div>
            </div>
            <div className="video-preview" style={{ background: "#000" }}>
              <video
                controls
                autoPlay
                style={{
                  width: "100%",
                  maxHeight: "500px",
                  objectFit: "contain"
                }}
                src={generatedVideo.videoUrl}
              />
            </div>
            <div style={{ marginTop: "10px", color: "#858595", fontSize: "0.85rem" }}>
              📁 {generatedVideo.fileName}
            </div>
          </section>
        )}

        <section className="generate-section">
          <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
            <button
              className="analyze-button"
              onClick={analyzeAudio}
              disabled={isAnalyzing || isGenerating}
              style={{
                opacity: (isAnalyzing || isGenerating) ? 0.6 : 1,
                cursor: (isAnalyzing || isGenerating) ? "not-allowed" : "pointer"
              }}
            >
              {isAnalyzing ? "⏳ Analyzing..." : "🎵 Analyze Audio Timing"}
            </button>

            <button
              className="analyze-button"
              onClick={analyzeEnergy}
              disabled={isAnalyzingEnergy || isGenerating}
              style={{
                opacity: (isAnalyzingEnergy || isGenerating) ? 0.6 : 1,
                cursor: (isAnalyzingEnergy || isGenerating) ? "not-allowed" : "pointer"
              }}
            >
              {isAnalyzingEnergy ? "⏳ Analyzing..." : "📊 Analyze Audio Energy"}
            </button>

            <button
              className="generate-button"
              onClick={generateVideo}
              disabled={isGenerating || !song || !lyrics.trim()}
              style={{
                opacity: (isGenerating || !song || !lyrics.trim()) ? 0.6 : 1,
                cursor: (isGenerating || !song || !lyrics.trim()) ? "not-allowed" : "pointer"
              }}
            >
              {isGenerating ? (
                "⏳ Generating..."
              ) : (
                <>
                  <span>▶</span>
                  Generate Lyric Video
                </>
              )}
            </button>
          </div>

          {/* Analysis Results */}
          {analysisResult && (
            <div className="analysis-results" style={{ marginTop: "20px" }}>
              <h3>🎯 Audio Timing Analysis</h3>
              <p>
                Silence regions detected:{" "}
                <strong>{analysisResult.silenceRegions.length}</strong>
              </p>
              {analysisResult.silenceRegions.length > 0 ? (
                <div className="silence-list">
                  {analysisResult.silenceRegions.slice(0, 10).map((region, index) => (
                    <div className="silence-region" key={index}>
                      Silence {index + 1}: {region.start.toFixed(2)}s → {region.end.toFixed(2)}s
                    </div>
                  ))}
                  {analysisResult.silenceRegions.length > 10 && (
                    <div className="silence-region" style={{ color: "#858595" }}>
                      ... and {analysisResult.silenceRegions.length - 10} more regions
                    </div>
                  )}
                </div>
              ) : (
                <p>No significant silence regions were detected.</p>
              )}
            </div>
          )}

          {/* Energy Results */}
          {energyResult && (
            <div className="analysis-results" style={{ marginTop: "20px", borderColor: "#2563eb" }}>
              <h3>📊 Audio Energy Analysis</h3>
              <p>
                Total samples: <strong>{energyResult.totalSamples}</strong>
              </p>
              <p>
                Active regions: <strong>{energyResult.activeRegions?.length || 0}</strong>
              </p>
              {energyResult.averageEnergy && (
                <p>
                  Average energy: <strong>{energyResult.averageEnergy.toFixed(2)} dB</strong>
                </p>
              )}
              {energyResult.lyricSections && (
                <p>
                  Lyric sections: <strong>{energyResult.lyricSections.length}</strong>
                </p>
              )}
            </div>
          )}

          <p style={{ marginTop: "20px" }}>
            Style: <strong>{style}</strong>
            {" • "}
            Background: <strong>{background}</strong>
            {" • "}
            Animation: <strong>{animation}</strong>
            {song && (
              <>
                {" • "}
                🎵 <strong>{song.name}</strong>
              </>
            )}
          </p>
        </section>
      </main>
    </div>
  );
}

export default App;