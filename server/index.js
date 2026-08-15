const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const {
  spawn,
  execFile,
  execFileSync
} = require("child_process");
const app = express();

const PORT = 5000;

const ROOT_DIR = path.join(__dirname, "..");
const TEMP_DIR = path.join(ROOT_DIR, "temp");
const OUTPUT_DIR = path.join(ROOT_DIR, "output");

// Create required folders
fs.mkdirSync(TEMP_DIR, { recursive: true });
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

// Middleware
app.use(cors());
app.use(express.json());

// Serve generated videos
app.use("/output", express.static(OUTPUT_DIR));


// ====================================
// MULTER AUDIO UPLOAD
// ====================================

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, TEMP_DIR);
  },

  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const extension = path.extname(file.originalname);

    cb(null, `audio-${timestamp}${extension}`);
  }
});

const upload = multer({
  storage: storage
});


// ====================================
// HEALTH CHECK
// ====================================

app.get("/api/health", (req, res) => {

  res.json({
    status: "online",
    message: "LYRICFORGE backend is running"
  });

});


// ====================================
// GET AUDIO DURATION
// ====================================

function getAudioDuration(audioPath) {

  return new Promise((resolve, reject) => {

    execFile(
      "ffprobe",
      [
        "-v",
        "error",

        "-show_entries",
        "format=duration",

        "-of",
        "default=noprint_wrappers=1:nokey=1",

        audioPath
      ],

      (error, stdout) => {

        if (error) {
          reject(error);
          return;
        }

        const duration = parseFloat(stdout);

        resolve(duration);

      }
    );

  });

}


// ====================================
// FORMAT TIME FOR SRT
// ====================================

function formatSrtTime(seconds) {

  const hours =
    Math.floor(seconds / 3600);

  const minutes =
    Math.floor((seconds % 3600) / 60);

  const secs =
    Math.floor(seconds % 60);

  const milliseconds =
    Math.floor(
      (seconds - Math.floor(seconds)) * 1000
    );

  return (
    String(hours).padStart(2, "0") +
    ":" +
    String(minutes).padStart(2, "0") +
    ":" +
    String(secs).padStart(2, "0") +
    "," +
    String(milliseconds).padStart(3, "0")
  );

}


// ====================================
// CREATE SRT SUBTITLES
// ====================================

function createSubtitles(
  lyrics,
  duration,
  srtPath
) {

  // Split the lyrics while preserving blank lines.
  // Blank lines will act as small section breaks.

  const rawLines = lyrics.split(/\r?\n/);

  const entries = [];

  let previousWasBlank = false;


  rawLines.forEach((rawLine) => {

    const line = rawLine.trim();


    // Detect blank lines

    if (line === "") {

      previousWasBlank = true;

      return;

    }


    // Count words

    const wordCount =
      line
        .split(/\s+/)
        .filter(Boolean)
        .length;


    // Count characters

    const characterCount =
      line.length;


    // Calculate the "weight" of the line.
    //
    // More words and characters = more time.

    let weight =
      wordCount * 2 +
      characterCount * 0.05;


    // Minimum weight so very short lines
    // do not disappear too quickly.

    weight =
      Math.max(weight, 2);


    entries.push({

      text: line,

      weight: weight,

      sectionBreak:
        previousWasBlank

    });


    previousWasBlank = false;

  });


  if (entries.length === 0) {

    throw new Error(
      "No valid lyric lines found."
    );

  }


  // ====================================
  // SECTION BREAKS
  // ====================================

  // Each blank line before a lyric line
  // creates a short pause.

  const sectionBreakCount =
    entries.filter(
      entry => entry.sectionBreak
    ).length;


  const pausePerBreak = 0.7;


  const totalPauseTime =
    sectionBreakCount *
    pausePerBreak;


  // Remaining time available for actual lyrics

  const availableLyricTime =
    Math.max(
      duration - totalPauseTime,
      entries.length
    );


  // ====================================
  // TOTAL WEIGHT
  // ====================================

  const totalWeight =
    entries.reduce(

      (total, entry) =>

        total +
        entry.weight,

      0

    );


  let currentTime = 0;

  let srtContent = "";


  // ====================================
  // CREATE SRT ENTRIES
  // ====================================

  entries.forEach(
    (entry, index) => {

      // Add pause before a new section

      if (
        entry.sectionBreak &&
        currentTime > 0
      ) {

        currentTime +=
          pausePerBreak;

      }


      const startTime =
        currentTime;


      // Calculate duration based on weight

      let lineDuration =
        (
          entry.weight /
          totalWeight
        ) *
        availableLyricTime;


      // Minimum display time

      lineDuration =
        Math.max(
          lineDuration,
          1.5
        );


      const endTime =
        Math.min(
          startTime +
          lineDuration,
          duration
        );


      // SRT number

      srtContent +=
        `${index + 1}\n`;


      // Start --> End

      srtContent +=
        `${formatSrtTime(startTime)} --> ` +
        `${formatSrtTime(endTime)}\n`;


      // Lyric text

      srtContent +=
        `${entry.text}\n\n`;


      // Move forward

      currentTime =
        endTime;

    }
  );


  // ====================================
  // SAVE SRT FILE
  // ====================================

  fs.writeFileSync(
    srtPath,
    srtContent,
    "utf8"
  );


  console.log("");

  console.log(
    "SMART TIMING GENERATED"
  );

  console.log(
    "Total lyric lines:",
    entries.length
  );

  console.log(
    "Section breaks:",
    sectionBreakCount
  );

  console.log(
    "Audio duration:",
    duration.toFixed(2),
    "seconds"
  );


  return entries.length;

}


// ====================================
// GENERATE LYRIC VIDEO
// ====================================

app.post(
  "/api/generate",
  upload.single("song"),

  async (req, res) => {

    try {

      const {
        lyrics,
        style,
        background,
        animation
      } = req.body;


      console.log("");
      console.log(
        "===================================="
      );

      console.log(
        " NEW LYRIC VIDEO REQUEST"
      );

      console.log(
        "===================================="
      );

      console.log(
        "Audio:",
        req.file
          ? req.file.originalname
          : "No file"
      );

      console.log("Lyrics:");
      console.log(lyrics);

      console.log(
        "Style:",
        style
      );

      console.log(
        "Background:",
        background
      );

      console.log(
        "Animation:",
        animation
      );

      console.log(
        "===================================="
      );


      // VALIDATION

      if (!req.file) {

        return res.status(400).json({

          success: false,

          message:
            "No audio file uploaded."

        });

      }

            // ====================================
      // PREPARE LYRIC LINES
      // ====================================

      const lyricLines =
        lyrics
          .split(/\r?\n/)
          .map(
            line =>
              line.trim()
          )
          .filter(
            line =>
              line.length > 0
          );


      console.log("");

      console.log(
        "===================================="
      );

      console.log(
        " LYRIC LINES PREPARED"
      );

      console.log(
        "===================================="
      );

      console.log(
        "Total lyric lines:",
        lyricLines.length
      );


      lyricLines.forEach(
        (line, index) => {

          console.log(
            `Line ${index + 1}: ${line}`
          );

        }
      );


      console.log(
        "===================================="
      );


      // ====================================
      // FILE PATHS
      // ====================================

      const timestamp =
        Date.now();


      const audioPath =
        req.file.path;


      const outputFileName =
        `lyric-video-${timestamp}.mp4`;


      const outputPath =
        path.join(
          OUTPUT_DIR,
          outputFileName
        );


      const srtFileName =
        `lyrics-${timestamp}.srt`;


      const srtPath =
        path.join(
          TEMP_DIR,
          srtFileName
        );


      // ====================================
      // GET AUDIO DURATION
      // ====================================

      console.log("");

      console.log(
        "Reading audio duration..."
      );


      const duration =
        await getAudioDuration(
          audioPath
        );


      console.log(
        "Audio duration:",
        duration,
        "seconds"
      );


      // ====================================
      // CREATE SUBTITLES
      // ====================================

      const lyricLineCount =
        createSubtitles(
          lyrics,
          duration,
          srtPath
        );


      console.log(
        "Lyric lines:",
        lyricLineCount
      );


      console.log("");

      console.log(
        "===================================="
      );

      console.log(
        " STARTING FFMPEG"
      );

      console.log(
        "===================================="
      );

      console.log(
        "Audio:",
        audioPath
      );

      console.log(
        "Subtitles:",
        srtPath
      );

      console.log(
        "Output:",
        outputPath
      );

      console.log(
        "===================================="
      );


      // ====================================
      // ESCAPE SUBTITLE PATH
      // ====================================

      const escapedSrtPath =
        srtPath
          .replace(/\\/g, "/")
          .replace(/:/g, "\\:");


      // ====================================
      // VIDEO FILTER
      // ====================================

      const videoFilter =
        `subtitles='${escapedSrtPath}':` +
        `force_style='` +
        `FontName=Arial,` +
        `FontSize=28,` +
        `PrimaryColour=&H00FFFFFF,` +
        `OutlineColour=&H00000000,` +
        `BorderStyle=1,` +
        `Outline=3,` +
        `Shadow=1,` +
        `Alignment=2,` +
        `MarginV=80` +
        `'`;


      // ====================================
      // FFMPEG COMMAND
      // ====================================

      const ffmpegArgs = [

        "-y",

        // Audio input

        "-i",
        audioPath,


        // Background video

        "-f",
        "lavfi",

        "-i",
        "color=c=black:s=1920x1080:r=30",


        // Video filter

        "-vf",
        videoFilter,


        // Video codec

        "-c:v",
        "libx264",

        "-preset",
        "medium",

        "-crf",
        "23",


        // Audio codec

        "-c:a",
        "aac",

        "-b:a",
        "192k",


        // Pixel format

        "-pix_fmt",
        "yuv420p",


        // Stop when audio ends

        "-shortest",


        // Output

        outputPath

      ];


      console.log("");

      console.log(
        "FFmpeg command:"
      );

      console.log(
        "ffmpeg",
        ffmpegArgs.join(" ")
      );

      console.log("");


      // ====================================
      // START FFMPEG
      // ====================================

      const ffmpeg =
        spawn(
          "ffmpeg",
          ffmpegArgs
        );


      ffmpeg.stderr.on(
        "data",
        (data) => {

          console.log(
            data.toString()
          );

        }
      );


      ffmpeg.on(
        "error",
        (error) => {

          console.error(
            "FFmpeg failed to start:",
            error
          );

          return res.status(500).json({

            success: false,

            message:
              "Could not start FFmpeg.",

            error:
              error.message

          });

        }
      );


      ffmpeg.on(
        "close",
        (code) => {

          console.log("");

          console.log(
            "===================================="
          );

          console.log(
            " FFMPEG FINISHED WITH CODE:",
            code
          );

          console.log(
            "===================================="
          );


          // SUCCESS

          if (code === 0) {

            console.log("");

            console.log(
              "🎉 LYRIC VIDEO GENERATED SUCCESSFULLY"
            );

            console.log(
              "Saved to:",
              outputPath
            );


            // Clean up SRT

            if (
              fs.existsSync(srtPath)
            ) {

              fs.unlinkSync(
                srtPath
              );

            }


            return res.json({

              success: true,

              message:
                "Lyric video generated successfully!",

              fileName:
                outputFileName,

              videoUrl:
                `http://localhost:${PORT}/output/${outputFileName}`

            });

          }


          // FAILURE

          console.error(
            "LYRIC VIDEO GENERATION FAILED"
          );


          return res.status(500).json({

            success: false,

            message:
              "Video generation failed.",

            exitCode:
              code

          });

        }
      );


    } catch (error) {

      console.error(
        "Generation error:",
        error
      );


      return res.status(500).json({

        success: false,

        message:
          "An error occurred while generating the video.",

        error:
          error.message

      });

    }

  }
);

// ====================================
// ANALYZE AUDIO SILENCE
// ====================================

app.post("/api/analyze-audio", upload.single("song"), (req, res) => {

  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "No audio file uploaded."
    });
  }

  const audioPath = req.file.path;

  console.log("");
  console.log("====================================");
  console.log(" ANALYZING AUDIO");
  console.log("====================================");
  console.log("Audio:", req.file.originalname);
  console.log("Path:", audioPath);
  console.log("====================================");


  // FFmpeg silence detection
  const ffmpegArgs = [

    "-i",
    audioPath,

    "-af",

    "silencedetect=noise=-35dB:d=0.4",

    "-f",

    "null",

    "-"
  ];


  console.log("");
  console.log("Running silence detection...");
  console.log("");


  const ffmpeg = spawn(
    "ffmpeg",
    ffmpegArgs
  );


  let output = "";


  // Capture FFmpeg output

  ffmpeg.stderr.on("data", (data) => {

    const text = data.toString();

    output += text;

    console.log(text);

  });


  ffmpeg.on("error", (error) => {

    console.error(
      "FFmpeg analysis failed:",
      error
    );

    return res.status(500).json({

      success: false,

      message:
        "Could not start FFmpeg audio analysis.",

      error:
        error.message

    });

  });


  ffmpeg.on("close", (code) => {

    console.log("");

    console.log(
      "===================================="
    );

    console.log(
      "AUDIO ANALYSIS FINISHED"
    );

    console.log(
      "FFmpeg exit code:",
      code
    );

    console.log(
      "===================================="
    );


    if (code !== 0) {

      return res.status(500).json({

        success: false,

        message:
          "Audio analysis failed.",

        exitCode:
          code

      });

    }


    // Extract silence start/end times

    const silenceStartRegex =
      /silence_start:\s*([0-9.]+)/g;

    const silenceEndRegex =
      /silence_end:\s*([0-9.]+)/g;


    const silenceStarts = [];

    const silenceEnds = [];


    let match;


    while (
      (match =
        silenceStartRegex.exec(output)) !== null
    ) {

      silenceStarts.push(
        parseFloat(match[1])
      );

    }


    while (
      (match =
        silenceEndRegex.exec(output)) !== null
    ) {

      silenceEnds.push(
        parseFloat(match[1])
      );

    }


    // Build silence regions

    const silenceRegions = [];


    const regionCount =
      Math.min(
        silenceStarts.length,
        silenceEnds.length
      );


    for (
      let i = 0;
      i < regionCount;
      i++
    ) {

      silenceRegions.push({

        start:
          silenceStarts[i],

        end:
          silenceEnds[i]

      });

    }


    console.log("");

    console.log(
      "SILENCE REGIONS DETECTED:"
    );


    if (
      silenceRegions.length === 0
    ) {

      console.log(
        "No significant silence detected."
      );

    } else {

      silenceRegions.forEach(
        (region, index) => {

          console.log(
            `Silence ${index + 1}: ` +
            `${region.start.toFixed(2)}s → ` +
            `${region.end.toFixed(2)}s`
          );

        }
      );

    }


    console.log("");


    return res.json({

      success: true,

      message:
        "Audio analysis completed.",

      silenceRegions

    });

  });

});


// ====================================
// DETECT ACTIVE AUDIO REGIONS
// ====================================

function detectActiveRegions(
  energyValues,
  audioDuration
) {

  if (
    !Array.isArray(energyValues) ||
    energyValues.length === 0 ||
    !Number.isFinite(audioDuration) ||
    audioDuration <= 0
  ) {

    return [];

  }


  const totalSamples =
    energyValues.length;


  const secondsPerSample =
    audioDuration / totalSamples;


  const validValues =
    energyValues.filter(
      value => Number.isFinite(value)
    );


  if (
    validValues.length === 0
  ) {

    return [];

  }


  const averageEnergy =
    validValues.reduce(
      (sum, value) =>
        sum + value,
      0
    ) /
    validValues.length;


  const activityThreshold =
    Math.max(
      averageEnergy - 12,
      -55
    );


  console.log("");

  console.log(
    "===================================="
  );

  console.log(
    " DETECTING ACTIVE AUDIO REGIONS"
  );

  console.log(
    "===================================="
  );

  console.log(
    "Audio duration:",
    audioDuration.toFixed(2),
    "seconds"
  );

  console.log(
    "Average energy:",
    averageEnergy.toFixed(2),
    "dB"
  );

  console.log(
    "Activity threshold:",
    activityThreshold.toFixed(2),
    "dB"
  );


  const rawRegions = [];

  let regionStart = null;


  for (
    let index = 0;
    index < energyValues.length;
    index++
  ) {

    const energy =
      energyValues[index];


    const isActive =
      Number.isFinite(energy) &&
      energy >= activityThreshold;


    if (
      isActive &&
      regionStart === null
    ) {

      regionStart = index;

    }


    if (
      !isActive &&
      regionStart !== null
    ) {

      const regionEnd =
        index - 1;


      rawRegions.push({

        start:
          regionStart *
          secondsPerSample,

        end:
          (regionEnd + 1) *
          secondsPerSample

      });


      regionStart = null;

    }

  }


  if (
    regionStart !== null
  ) {

    rawRegions.push({

      start:
        regionStart *
        secondsPerSample,

      end:
        audioDuration

    });

  }


  const mergedRegions = [];

  const maxGap = 1.2;


  for (
    const region of rawRegions
  ) {

    if (
      mergedRegions.length === 0
    ) {

      mergedRegions.push(
        { ...region }
      );

      continue;

    }


    const previousRegion =
      mergedRegions[
        mergedRegions.length - 1
      ];


    const gap =
      region.start -
      previousRegion.end;


    if (
      gap <= maxGap
    ) {

      previousRegion.end =
        region.end;

    } else {

      mergedRegions.push(
        { ...region }
      );

    }

  }


  const minimumRegionDuration =
    0.8;


  const activeRegions =
    mergedRegions.filter(
      region =>
        (
          region.end -
          region.start
        ) >= minimumRegionDuration
    );


  console.log("");

  console.log(
    "Active regions detected:",
    activeRegions.length
  );


  activeRegions
    .slice(0, 30)
    .forEach(
      (region, index) => {

        console.log(

          `Region ${index + 1}: ` +
          `${region.start.toFixed(2)}s → ` +
          `${region.end.toFixed(2)}s ` +
          `(${(
            region.end -
            region.start
          ).toFixed(2)}s)`

        );

      }
    );


  console.log(
    "===================================="
  );


  return activeRegions;

}

// ====================================
// BUILD LYRIC TIMING SECTIONS
// ====================================

function buildLyricSections(
  activeRegions,
  audioDuration,
  energyValues
) {

  // If no active regions were found,
  // use the whole audio as one section.

  if (
    !Array.isArray(activeRegions) ||
    activeRegions.length === 0
  ) {

    return [
      {
        start: 0,
        end: audioDuration
      }
    ];

  }


  // ====================================
  // FILTER OUT VERY SHORT REGIONS
  // ====================================

  const usableRegions =
    activeRegions.filter(
      region =>
        Number.isFinite(region.start) &&
        Number.isFinite(region.end) &&
        region.end > region.start
    );


  if (
    usableRegions.length === 0
  ) {

    return [
      {
        start: 0,
        end: audioDuration
      }
    ];

  }


  // ====================================
  // CREATE SECTIONS
  // ====================================

  const lyricSections = [];


const maximumSectionDuration =
  12;


const boundarySearchWindow =
  3;


for (
  const region of usableRegions
) {

  const regionStart =
    Math.max(
      0,
      region.start
    );


  const regionEnd =
    Math.min(
      audioDuration,
      region.end
    );


  const regionDuration =
    regionEnd -
    regionStart;


  // If the region is short enough,
  // keep it as one section.

  if (
    regionDuration <=
    maximumSectionDuration
  ) {

    lyricSections.push({

      start:
        regionStart,

      end:
        regionEnd

    });

    continue;

  }


  // Split long regions into
  // smaller timing sections.

  let currentStart =
    regionStart;


  while (
  currentStart <
  regionEnd
) {

  const targetEnd =
    Math.min(
      currentStart +
      maximumSectionDuration,
      regionEnd
    );


  // If we are already at the
  // end of the region, no need
  // to search for a boundary.

  let currentEnd =
    targetEnd;


  if (
    targetEnd <
    regionEnd &&
    Array.isArray(energyValues) &&
    energyValues.length > 0
  ) {

    const secondsPerSample =
      audioDuration /
      energyValues.length;


    const searchStartTime =
      Math.max(
        currentStart + 1,
        targetEnd -
        boundarySearchWindow
      );


    const searchEndTime =
      Math.min(
        regionEnd,
        targetEnd +
        boundarySearchWindow
      );


    const startIndex =
      Math.max(
        0,
        Math.floor(
          searchStartTime /
          secondsPerSample
        )
      );


    const endIndex =
      Math.min(
        energyValues.length - 1,
        Math.ceil(
          searchEndTime /
          secondsPerSample
        )
      );


    let quietestIndex =
      -1;


    let quietestEnergy =
      Infinity;


    for (
      let index = startIndex;
      index <= endIndex;
      index++
    ) {

      const energy =
        energyValues[index];


      if (
        Number.isFinite(energy) &&
        energy <
        quietestEnergy
      ) {

        quietestEnergy =
          energy;

        quietestIndex =
          index;

      }

    }


    if (
      quietestIndex !== -1
    ) {

      const quietestTime =
        quietestIndex *
        secondsPerSample;


      if (
        quietestTime >
        currentStart + 1
      ) {

        currentEnd =
          quietestTime;

      }

    }

  }


  lyricSections.push({

    start:
      currentStart,

    end:
      currentEnd

  });


  currentStart =
    currentEnd;

}

}

  // ====================================
  // MERGE VERY SHORT FINAL SECTION
  // ====================================

  const minimumFinalSectionDuration =
    3;


  if (
    lyricSections.length >= 2
  ) {

    const lastSection =
      lyricSections[
        lyricSections.length - 1
      ];


    const lastSectionDuration =
      lastSection.end -
      lastSection.start;


    if (
      lastSectionDuration <
      minimumFinalSectionDuration
    ) {

      const previousSection =
        lyricSections[
          lyricSections.length - 2
        ];


      previousSection.end =
        lastSection.end;


      lyricSections.pop();

    }

  }

  // ====================================
  // MERGE VERY SHORT SECTIONS
  // ====================================
      const minimumSectionDuration =
    3;


  for (
    let index =
      lyricSections.length - 1;
    index >= 0;
    index--
  ) {

    const section =
      lyricSections[index];


    const sectionDuration =
      section.end -
      section.start;


    if (
      sectionDuration <
      minimumSectionDuration
    ) {

      // If there is a previous section,
      // merge the short section into it.

      if (
        index > 0
      ) {

        lyricSections[
          index - 1
        ].end =
          section.end;


        lyricSections.splice(
          index,
          1
        );

      }


      // If it is the first section,
      // merge it into the next section.

      else if (
        lyricSections.length > 1
      ) {

        lyricSections[
          index + 1
        ].start =
          section.start;


        lyricSections.splice(
          index,
          1
        );

      }

    }

  }
  // ====================================
  // LOG RESULTS
  // ====================================

  console.log("");

  console.log(
    "===================================="
  );

  console.log(
    " LYRIC TIMING SECTIONS"
  );

  console.log(
    "===================================="
  );

  console.log(
    "Sections created:",
    lyricSections.length
  );


  lyricSections.forEach(
    (section, index) => {

      console.log(

        `Section ${index + 1}: ` +
        `${section.start.toFixed(2)}s → ` +
        `${section.end.toFixed(2)}s ` +
        `(${(
          section.end -
          section.start
        ).toFixed(2)}s)`

      );

    }
  );


  console.log(
    "===================================="
  );


  return lyricSections;

}

// ====================================
// ANALYZE AUDIO ENERGY
// ====================================
app.post("/api/analyze-energy", upload.single("song"), (req, res) => {

  if (!req.file) {

    return res.status(400).json({

      success: false,

      message:
        "No audio file uploaded."

    });

  }


  const audioPath =
    req.file.path;
let audioDuration = 0;

try {

  const durationOutput =
    execFileSync(
      "ffprobe",
      [

        "-v",
        "error",

        "-show_entries",
        "format=duration",

        "-of",
        "default=noprint_wrappers=1:nokey=1",

        audioPath

      ],
      {
        encoding: "utf8"
      }
    );

  audioDuration =
    parseFloat(
      durationOutput.trim()
    );

  console.log(
    "Audio duration:",
    audioDuration.toFixed(2),
    "seconds"
  );

} catch (error) {

  console.error(
    "Could not detect audio duration:",
    error.message
  );

}

  console.log("");

  console.log(
    "===================================="
  );

  console.log(
    " ANALYZING AUDIO ENERGY"
  );

  console.log(
    "===================================="
  );

  console.log(
    "Audio:",
    req.file.originalname
  );

  console.log(
    "Path:",
    audioPath
  );

  console.log(
    "===================================="
  );


  const ffmpegArgs = [

    "-i",
    audioPath,

    "-af",

    "astats=metadata=1:reset=1," +
    "ametadata=print:key=lavfi.astats.Overall.RMS_level",

    "-f",

    "null",

    "-"

  ];


  console.log("");

  console.log(
    "Running audio energy analysis..."
  );

  console.log("");


  const ffmpeg =
    spawn(
      "ffmpeg",
      ffmpegArgs
    );


  let output =
    "";


  ffmpeg.stderr.on(
    "data",
    (data) => {

      output +=
        data.toString();

    }
  );


  ffmpeg.on(
    "error",
    (error) => {

      console.error(
        "FFmpeg energy analysis failed:",
        error
      );


      return res.status(500).json({

        success: false,

        message:
          "Could not start FFmpeg energy analysis.",

        error:
          error.message

      });

    }
  );


  ffmpeg.on(
    "close",
    (code) => {

      console.log("");

      console.log(
        "===================================="
      );

      console.log(
        "AUDIO ENERGY ANALYSIS FINISHED"
      );

      console.log(
        "FFmpeg exit code:",
        code
      );

      console.log(
        "===================================="
      );


      if (code !== 0) {

        return res.status(500).json({

          success: false,

          message:
            "Audio energy analysis failed.",

          exitCode:
            code

        });

      }


      // ====================================
      // EXTRACT RMS ENERGY VALUES
      // ====================================

      const energyRegex =
        /lavfi\.astats\.Overall\.RMS_level=([-0-9.]+)/g;


      const energyValues =
        [];


      let match;


      while (
        (
          match =
          energyRegex.exec(output)
        ) !== null
      ) {

        const value =
          parseFloat(
            match[1]
          );


        if (
          Number.isFinite(value)
        ) {

          energyValues.push(
            value
          );

        }

      }
      const activeRegions =
  detectActiveRegions(
    energyValues,
    audioDuration
  );

  
  const lyricSections =
  buildLyricSections(
    activeRegions,
    audioDuration,
    energyValues
  );
      // ====================================
      // DETECT ACTIVE AUDIO REGIONS
      // ====================================

      console.log("");

      console.log(
        "ENERGY VALUES DETECTED:"
      );

      console.log(
        "Total valid samples:",
        energyValues.length
      );


      energyValues
        .slice(0, 30)
        .forEach(
          (energy, index) => {

            console.log(
              `Sample ${index + 1}: ` +
              `${energy.toFixed(2)} dB`
            );

          }
        );


      // ====================================
      // CALCULATE ENERGY STATISTICS
      // ====================================

      let minEnergy =
        null;

      let maxEnergy =
        null;

      let averageEnergy =
        null;


      if (
        energyValues.length > 0
      ) {

        minEnergy =
          Math.min(
            ...energyValues
          );


        maxEnergy =
          Math.max(
            ...energyValues
          );


        averageEnergy =
          energyValues.reduce(
            (sum, value) =>
              sum + value,
            0
          ) /
          energyValues.length;

      }


      console.log("");

      console.log(
        "ENERGY STATISTICS"
      );

      console.log(
        "------------------------------"
      );


      if (
        minEnergy !== null
      ) {

        console.log(
          "Minimum:",
          minEnergy.toFixed(2),
          "dB"
        );

        console.log(
          "Maximum:",
          maxEnergy.toFixed(2),
          "dB"
        );

        console.log(
          "Average:",
          averageEnergy.toFixed(2),
          "dB"
        );

      }


      console.log(
        "------------------------------"
      );


      // ====================================
      // RETURN RESULTS TO FRONTEND
      // ====================================

      return res.json({

        success: true,

        message:
          "Audio energy analysis completed successfully.",

        totalSamples:
          energyValues.length,

        minEnergy,

        maxEnergy,

        averageEnergy,

        energyValues,

activeRegions,

lyricSections
      });

    }
  );

});
// ====================================
// DETECT ACTIVE AUDIO REGIONS
// ====================================

function detectActiveRegions(
  energyValues,
  audioDuration
) {

  if (
    !Array.isArray(energyValues) ||
    energyValues.length === 0
  ) {

    return [];

  }


  // ====================================
  // CALCULATE SAMPLE TIMING
  // ====================================

  const totalSamples =
    energyValues.length;


  const secondsPerSample =
    audioDuration / totalSamples;


  // ====================================
  // CALCULATE ENERGY STATISTICS
  // ====================================

  const sortedValues =
    [...energyValues]
      .filter(
        value =>
          Number.isFinite(value)
      )
      .sort(
        (a, b) => a - b
      );


  if (
    sortedValues.length === 0
  ) {

    return [];

  }


  const averageEnergy =
    sortedValues.reduce(
      (sum, value) =>
        sum + value,
      0
    ) /
    sortedValues.length;


  // ====================================
  // CALCULATE A DYNAMIC THRESHOLD
  // ====================================

  // We use a threshold below the average
  // so quieter vocal passages are not
  // immediately discarded.

  const activityThreshold =
  Math.max(
    averageEnergy - 5,
    -32
  );


  console.log("");
  console.log("====================================");
  console.log(" DETECTING ACTIVE AUDIO REGIONS");
  console.log("====================================");

  console.log(
    "Average energy:",
    averageEnergy.toFixed(2),
    "dB"
  );

  console.log(
    "Activity threshold:",
    activityThreshold.toFixed(2),
    "dB"
  );


  // ====================================
  // FIND ACTIVE SAMPLES
  // ====================================

  const rawRegions = [];

  let regionStart = null;


  for (
    let index = 0;
    index < energyValues.length;
    index++
  ) {

    const energy =
      energyValues[index];


    const isActive =
      Number.isFinite(energy) &&
      energy >= activityThreshold;


    if (
      isActive &&
      regionStart === null
    ) {

      regionStart = index;

    }


    if (
      !isActive &&
      regionStart !== null
    ) {

      const regionEnd =
        index - 1;


      rawRegions.push({

        start:
          regionStart *
          secondsPerSample,

        end:
          (regionEnd + 1) *
          secondsPerSample

      });


      regionStart = null;

    }

  }


  // ====================================
  // HANDLE REGION THAT REACHES END
  // ====================================

  if (
    regionStart !== null
  ) {

    rawRegions.push({

      start:
        regionStart *
        secondsPerSample,

      end:
        audioDuration

    });

  }


  // ====================================
  // MERGE NEARBY REGIONS
  // ====================================

  const mergedRegions = [];


  const maxGap =
    1.2;


  for (
    const region of rawRegions
  ) {

    if (
      mergedRegions.length === 0
    ) {

      mergedRegions.push(
        { ...region }
      );

      continue;

    }


    const previousRegion =
      mergedRegions[
        mergedRegions.length - 1
      ];


    const gap =
      region.start -
      previousRegion.end;


    if (
      gap <= maxGap
    ) {

      previousRegion.end =
        region.end;

    } else {

      mergedRegions.push(
        { ...region }
      );

    }

  }


  // ====================================
  // REMOVE VERY SHORT REGIONS
  // ====================================

  const minimumRegionDuration =
    0.8;


  const activeRegions =
    mergedRegions.filter(
      region => {

        const duration =
          region.end -
          region.start;


        return (
          duration >=
          minimumRegionDuration
        );

      }
    );


  // ====================================
  // LOG RESULTS
  // ====================================

  console.log("");

  console.log(
    "Active regions detected:",
    activeRegions.length
  );


  activeRegions
    .slice(0, 30)
    .forEach(
      (region, index) => {

        console.log(

          `Region ${index + 1}: ` +
          `${region.start.toFixed(2)}s → ` +
          `${region.end.toFixed(2)}s ` +
          `(${(region.end - region.start).toFixed(2)}s)`

        );

      }
    );


  console.log(
    "===================================="
  );


  return activeRegions;

}


// ====================================
// START SERVER
// ====================================


app.listen(
  PORT,
  () => {

    console.log("");

    console.log(
      "===================================="
    );

    console.log(
      " LYRIC VIDEO GENERATOR SERVER"
    );

    console.log(
      "===================================="
    );

    console.log(
      `Server running on port ${PORT}`
    );

    console.log(
      `http://localhost:${PORT}`
    );

    console.log(
      "===================================="
    );

  }
);