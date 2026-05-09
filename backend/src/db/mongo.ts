import mongoose from 'mongoose';
import { logger } from '../utils/logger';

export async function initMongo() {
  const uri = process.env.DOCUMENTDB_URI ?? 'mongodb://localhost:27017/thinksync';
  await mongoose.connect(uri, {
    retryWrites: false,
    serverSelectionTimeoutMS: 5_000,
  });
  logger.info('mongo connected');
}

const TranscriptChunkSchema = new mongoose.Schema(
  {
    meetingId: { type: String, index: true },
    startMs: Number,
    endMs: Number,
    speakerLabel: String,
    speakerId: String,
    text: String,
    confidence: Number,
    isPartial: Boolean,
    sentiment: String,
    fillerCount: Number,
    redactedSpans: [{ type: { type: String }, startChar: Number, endChar: Number }],
  },
  { timestamps: true },
);
TranscriptChunkSchema.index({ meetingId: 1, startMs: 1 });
export const TranscriptChunk = mongoose.model('TranscriptChunk', TranscriptChunkSchema);

const AgentTraceSchema = new mongoose.Schema(
  {
    runId: { type: String, index: true },
    step: Number,
    nodeName: String,
    nodeType: String,
    input: mongoose.Schema.Types.Mixed,
    output: mongoose.Schema.Types.Mixed,
    tokensIn: Number,
    tokensOut: Number,
    latencyMs: Number,
  },
  { timestamps: true },
);
export const AgentTrace = mongoose.model('AgentTrace', AgentTraceSchema);
