// Architecture overview for the ThinkSync meeting bot.
//
// Read.ai-style bots work like this: they are headless browser sessions
// (Chrome via Playwright) that log into a Google account, click "Join now"
// on a meet/zoom/teams invite, request microphone+camera permissions, and
// then capture the page's audio output through a virtual audio sink.
//
// In this repo:
//   1. The backend posts a "dispatch" job to SQS containing
//      { meetingId, platform, joinUrl, displayName, language }.
//   2. A bot worker (this process) pulls the job, spawns a Playwright
//      Chromium instance with --use-fake-ui-for-media-stream and a virtual
//      audio device, navigates to joinUrl, and runs the platform-specific
//      join flow (google-meet/, zoom/, teams/).
//   3. While the call runs, an in-page MediaRecorder + chrome.tabCapture
//      shim feeds raw 16kHz mono PCM into a Node ffmpeg pipe. We split the
//      stream into 200ms chunks, push each chunk onto an Amazon Kinesis
//      Data Stream keyed by meetingId, and also write the raw recording
//      to S3 in 30-second segments.
//   4. The backend's transcribe-streaming worker consumes the Kinesis
//      stream, sends bytes to Amazon Transcribe Streaming (with custom
//      vocabulary + speaker diarization), and emits transcript chunks
//      onto a Redis pub/sub channel.
//   5. When the host ends the meeting (or we detect the "Meeting ended"
//      banner), the bot uploads the final recording to S3, marks the
//      session as COMPLETED in DynamoDB, and exits.
//
// The three platform adapters (google-meet, zoom, teams) all implement
// the same MeetingAdapter interface and only differ in selectors,
// captcha/lobby handling, and the URL pattern they recognize.

export const BOT_VERSION = '0.1.0';
