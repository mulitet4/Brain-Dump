import fs from "fs"
import path from "path"
import { compileMDX } from "next-mdx-remote/rsc"
import rehypeAutolinkHeadings from "rehype-autolink-headings"
import rehypePrettyCode from "rehype-pretty-code"
import rehypeSlug from "rehype-slug"
import remarkGfm from "remark-gfm"

export interface Post {
  title: string
  description: string
  date: string
  slug: string
  image?: string
  authors?: string[]
  categories?: string[]
  content: any
}

const postsDirectory = path.join(process.cwd(), "content/blog")

export async function getPostBySlug(slug: string): Promise<Post | null> {
  try {
    const filePath = path.join(postsDirectory, `${slug}.mdx`)
    const fileContents = fs.readFileSync(filePath, "utf8")

    const { content, frontmatter } = await compileMDX<{
      title: string
      description: string
      date: string
      image?: string
      authors?: string[]
      categories?: string[]
    }>({
      source: fileContents,
      options: {
        parseFrontmatter: true,
        mdxOptions: {
          remarkPlugins: [remarkGfm],
          rehypePlugins: [
            rehypeSlug,
            [
              rehypePrettyCode,
              {
                theme: "github-dark",
                onVisitLine(node: any) {
                  if (node.children.length === 0) {
                    node.children = [{ type: "text", value: " " }]
                  }
                },
                onVisitHighlightedLine(node: any) {
                  node.properties.className.push("line--highlighted")
                },
                onVisitHighlightedWord(node: any) {
                  node.properties.className = ["word--highlighted"]
                },
              },
            ],
            [
              rehypeAutolinkHeadings,
              {
                properties: {
                  className: ["subheading-anchor"],
                  ariaLabel: "Link to section",
                },
              },
            ],
          ],
        },
      },
    })

    return {
      ...frontmatter,
      slug,
      content,
    }
  } catch (error) {
    console.error(`Error getting post by slug: ${slug}`, error)
    return null
  }
}

export async function getAllPosts(): Promise<Post[]> {
  try {
    if (!fs.existsSync(postsDirectory)) {
      console.warn("Blog directory does not exist. Creating it...")
      fs.mkdirSync(postsDirectory, { recursive: true })
      return []
    }

    const fileNames = fs.readdirSync(postsDirectory)
    const allPostsData = await Promise.all(
      fileNames
        .filter((fileName) => fileName.endsWith(".mdx"))
        .map(async (fileName) => {
          const slug = fileName.replace(/\.mdx$/, "")
          const post = await getPostBySlug(slug)
          return post
        }),
    )

    // Filter out any null posts and sort by date
    return allPostsData
      .filter((post): post is Post => post !== null)
      .sort((a, b) => (new Date(a.date) > new Date(b.date) ? -1 : 1))
  } catch (error) {
    console.error("Error getting all posts", error)
    return []
  }
}
