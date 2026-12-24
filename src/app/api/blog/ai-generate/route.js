import { NextResponse } from 'next/server';
import { aiComplete, parseAIJson } from '@/lib/ai-client';
import { authenticateRequest } from '@/lib/server-auth';

export async function POST(request) {
  try {
    const { error: authError } = await authenticateRequest(request);
    if (authError) return authError;

    const body = await request.json();
    const { trade, location, topic, businessName, tone } = body;

    if (!trade || !topic) {
      return NextResponse.json(
        { error: 'Trade and topic are required.' },
        { status: 400 }
      );
    }

    if (!process.env.ANTHROPIC_API_KEY && !process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: 'AI not configured. Set ANTHROPIC_API_KEY or OPENAI_API_KEY in environment variables.' },
        { status: 503 },
      );
    }

    const systemPrompt = `You are an expert SEO content writer for home service and trade businesses. You write blog posts that:
- Are optimized for local SEO (mention the location/region 2-3 times total, not in every paragraph)
- When a location includes "surrounding areas", refer broadly to the service area (e.g. "the [city] area", "our service area", "[city] and nearby communities") rather than repeating the exact city name throughout
- Are helpful and informative for homeowners
- Build trust and position the business as an expert
- Include a clear call-to-action at the end
- Use H2 and H3 subheadings for structure
- Are 600-900 words
- Sound professional but approachable, not salesy

Return your response as a JSON object with these fields:
{
  "title": "SEO-optimized blog post title",
  "excerpt": "2-3 sentence preview/excerpt for blog listing",
  "content": "Full blog post in Markdown format with ## and ### headings",
  "metaTitle": "SEO meta title (under 60 chars)",
  "metaDescription": "SEO meta description (under 160 chars)",
  "metaKeywords": "comma-separated SEO keywords"
}

Return ONLY valid JSON. No markdown code fences.`;

    const userPrompt = `Write a blog post for a ${trade} business${businessName ? ` called "${businessName}"` : ''}${location ? ` in ${location}` : ''}.

Topic: ${topic}
Tone: ${tone || 'professional and helpful'}

The post should help homeowners understand this topic and encourage them to hire a professional.`;

    const aiResult = await aiComplete({
      systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
      maxTokens: 2000,
      temperature: 0.7,
      tier: 'high',
    });

    // Parse the JSON response
    let parsed;
    try {
      parsed = parseAIJson(aiResult.content);
    } catch {
      // If JSON parsing fails, wrap the raw content
      parsed = {
        title: topic,
        excerpt: '',
        content: aiResult.content,
        metaTitle: topic.substring(0, 60),
        metaDescription: '',
        metaKeywords: trade,
      };
    }

    // Count words
    const wordCount = (parsed.content || '').split(/\s+/).filter(Boolean).length;

    return NextResponse.json({
      ...parsed,
      wordCount,
      trade,
      location: location || '',
      topic,
    });
  } catch (error) {
    console.error('[Blog AI] Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to generate blog post. Please try again.';
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
