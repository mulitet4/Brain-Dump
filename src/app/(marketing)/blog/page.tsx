import type { Metadata } from "next";
import Link from "next/link";
import { getAllPosts } from "@/lib/controllers/mdx";
import { formatDate } from "@/lib/utils";
import Image from "next/image";
import { motion } from "framer-motion";

export const metadata: Metadata = {
  title: "Blog",
  description: "Read our latest blog posts",
};

export default async function BlogPage() {
  const posts = await getAllPosts();

  return (
    <motion.div
      className="container py-12"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <div className="flex flex-col items-start gap-4 md:flex-row md:justify-between md:gap-8">
        <div className="flex-1 space-y-4">
          <h1 className="inline-block text-4xl font-bold tracking-tight lg:text-5xl">
            Blog
          </h1>
          <p className="text-xl text-muted-foreground">
            Our latest news and articles
          </p>
        </div>
      </div>
      <hr className="my-8" />
      {posts?.length ? (
        <div className="grid gap-10 sm:grid-cols-2">
          {posts.map((post, index) => (
            <article
              key={post.slug}
              className="group relative flex flex-col space-y-2"
            >
              {post.image && (
                <div className="aspect-video overflow-hidden rounded-md">
                  <Image
                    src={post.image || "/placeholder.svg"}
                    alt={post.title}
                    width={804}
                    height={452}
                    className="h-full w-full object-cover transition-all group-hover:scale-105"
                  />
                </div>
              )}
              <h2 className="text-2xl font-bold">{post.title}</h2>
              {post.date && (
                <p className="text-sm text-muted-foreground">
                  {formatDate(post.date)}
                </p>
              )}
              {post.description && (
                <p className="text-muted-foreground">{post.description}</p>
              )}
              <Link href={`/blog/${post.slug}`} className="absolute inset-0">
                <span className="sr-only">View Article</span>
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <p>No posts published.</p>
      )}
    </motion.div>
  );
}
