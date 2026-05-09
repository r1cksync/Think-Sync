import { BedrockRuntimeClient, InvokeModelCommand, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';

const client = new BedrockRuntimeClient({ region: process.env.BEDROCK_REGION ?? 'us-east-1' });

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export async function chat(messages: ChatMessage[], opts: { model?: string; maxTokens?: number; temperature?: number } = {}) {
  const modelId = opts.model ?? process.env.BEDROCK_PRIMARY_MODEL!;
  const sys = messages.filter((m) => m.role === 'system').map((m) => ({ text: m.content }));
  const conv = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({ role: m.role, content: [{ text: m.content }] }));

  const out = await client.send(
    new ConverseCommand({
      modelId,
      messages: conv as never,
      system: sys.length ? sys : undefined,
      inferenceConfig: { maxTokens: opts.maxTokens ?? 2048, temperature: opts.temperature ?? 0.2 },
    }),
  );
  const text = out.output?.message?.content?.[0]?.text ?? '';
  return {
    text,
    inputTokens: out.usage?.inputTokens ?? 0,
    outputTokens: out.usage?.outputTokens ?? 0,
  };
}

export async function embed(text: string, model = process.env.BEDROCK_EMBED_MODEL!) {
  const out = await client.send(
    new InvokeModelCommand({
      modelId: model,
      body: JSON.stringify({ inputText: text }),
      contentType: 'application/json',
    }),
  );
  const decoded = JSON.parse(new TextDecoder().decode(out.body));
  return decoded.embedding as number[];
}
