import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getPostBySlug, getAllPosts } from "@/lib/controllers/mdx"
import { formatDate } from "@/lib/utils"
import Image from "next/image"
import styles from "./mdx.module.css"

interface PostPageProps {
  params: {
    slug: string
  }
}

export async function generateMetadata({ params }: PostPageProps): Promise<Metadata> {
  const post = await getPostBySlug(params.slug)


  if (!post) {
    return {}
  }

  return {
    title: post.title,
    description: post.description,
    authors: post.authors?.map((author) => ({
      name: author,
    })),
    openGraph: {
      title: post.title,
      description: post.description,
      type: "article",
      url: `${process.env.NEXT_PUBLIC_APP_URL}/blog/${post.slug}`,
      images: [
        {
          url: post.image ?? `${process.env.NEXT_PUBLIC_APP_URL}/og.jpg`,
          width: 1200,
          height: 630,
          alt: post.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.description,
      images: [post.image ?? `${process.env.NEXT_PUBLIC_APP_URL}/og.jpg`],
    },
  }
}

export async function generateStaticParams() {
  const posts = await getAllPosts()
  return posts.map((post) => ({ slug: post.slug }))
}

export default async function PostPage({ params }: PostPageProps) {
  const post = await getPostBySlug(params.slug)

  if (!post) {
    notFound()
  }

  return (
    <article className="container py-12">
      <div className="space-y-4">
        <h1 className="inline-block text-4xl font-bold tracking-tight lg:text-5xl">{post.title}</h1>
        {post.date && <p className="text-sm text-muted-foreground">{formatDate(post.date)}</p>}
      </div>
      {/* {post.image && (
        <div className="mt-8 aspect-video rounded-md">
          <Image
            src={post.image || "/placeholder.svg"}
            alt={post.title}
            width={804}
            height={452}
            className="object-cover"
          />
        </div>
      )} */}
      <div className="h-8"></div>
      <div className={styles.mdx}>

      {post.content}
      </div>
    </article>
  )
}
