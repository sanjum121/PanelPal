import { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { ProjectProfileSchema } from '@/lib/schemas';
import { callLLM } from '@/lib/llm';
import { ingestPrompt } from '@/lib/prompts';
import { promises as fs } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { parse as parsePDF } from 'pdf-parse';

export async function POST(request: NextRequest) {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const text = formData.get('text') as string;

    let content = '';

    if (file) {
        const buffer = await file.arrayBuffer();
        const pdfBuffer = Buffer.from(buffer);
        const pdfData = await parsePDF(pdfBuffer);
        content = pdfData.text.substring(0, 8000);
    } else if (text) {
        content = text.substring(0, 8000);
    } else {
        return NextResponse.json({ error: 'No file or text provided' }, { status: 400 });
    }

    const prompt = ingestPrompt(content);
    const llmResponse = await callLLM({
    jsonSchema: ProjectProfileSchema,

        system: 'You are a helpful assistant.',
        messages: [{ role: 'user', content: prompt }],
        jsonSchema: ProjectProfileSchema,
        temperature: 0.7,
    });

    const projectProfile = ProjectProfileSchema.safeParse(llmResponse);
if (!projectProfile.success) {
    return NextResponse.json({ error: 'Failed to parse ProjectProfileSchema' }, { status: 400 });
}

    return NextResponse.json(projectProfile, { status: 201 });
}
