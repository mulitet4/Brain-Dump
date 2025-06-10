import { NextResponse } from "next/server"
import { getAllPosts } from "@/lib/controllers/mdx"
import { siteConfig } from "@/lib/config"

export async function GET() {
  const posts = await getAllPosts()
  const baseUrl = siteConfig.url

  // Create RSS feed XML
  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${siteConfig.name}</title>
    <link>${baseUrl}</link>
    <description>${siteConfig.description}</description>
    <language>en</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${baseUrl}/rss.xml" rel="self" type="application/rss+xml"/>
    ${posts
      .map(
        (post) => `
    <item>
      <title>${post.title}</title>
      <link>${baseUrl}/blog/${post.slug}</link>
      <description>${post.description}</description>
      <pubDate>${new Date(post.date).toUTCString()}</pubDate>
      <guid>${baseUrl}/blog/${post.slug}</guid>
      ${post.authors ? post.authors.map((author) => `<author>${author}</author>`).join("") : ""}
      ${post.categories ? post.categories.map((category) => `<category>${category}</category>`).join("") : ""}
    </item>`,
      )
      .join("")}
  </channel>
</rss>`

  // Return the RSS feed as XML
  return new NextResponse(rss, {
    headers: {
      "Content-Type": "application/xml",
      "Cache-Control": "public, max-age=3600",
    },
  })
}
