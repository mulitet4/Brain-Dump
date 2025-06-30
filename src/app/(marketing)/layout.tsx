'use client'

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import HomeButton from "@/components/landing/home-button";
import DashboardLoginButton from "@/components/landing/dashboard-login-button";
import { siteConfig } from "@/lib/config";

const menuItems = {
  '/': 'Home',
  '/#features': 'Features',
  '/#pricing': 'Pricing',
  '/contact': 'Contact',
};

const fadeIn = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5 }
};

export default function SiteLayout({ children }) {
  return (
    <div className="relative min-h-screen bg-gradient-to-b from-background via-background/95 to-background/90 font-sans">
      <div className="absolute inset-0 -z-10 h-full w-full bg-[linear-gradient(to_right,#4f4f4f2e_1px,transparent_1px),linear-gradient(to_bottom,#4f4f4f2e_1px,transparent_1px)] bg-[size:14px_24px]" />
      
      <motion.header 
        className="fixed top-0 z-50 w-full backdrop-blur-xl border-b border-foreground/10"
        initial={fadeIn.initial}
        animate={fadeIn.animate}
        transition={fadeIn.transition}
      >
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <motion.div whileHover={{ scale: 1.05 }}>
              <HomeButton />
            </motion.div>
            
            <nav className="hidden md:block">
              <ul className="flex items-center space-x-2">
                {Object.entries(menuItems).map(([href, text]) => (
                  <motion.li key={href} whileHover={{ scale: 1.05 }}>
                    <Button
                      asChild
                      variant="ghost"
                      className="text-sm font-medium text-foreground/80 hover:text-foreground hover:bg-foreground/5"
                    >
                      <Link href={href}>{text}</Link>
                    </Button>
                  </motion.li>
                ))}
              </ul>
            </nav>
            
            <motion.div 
              className="flex items-center space-x-4"
              whileHover={{ scale: 1.05 }}
            >
              <DashboardLoginButton href="/signin">
                Get Started
              </DashboardLoginButton>
            </motion.div>
          </div>
        </div>
      </motion.header>

      <main className="pt-16 ">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          {children}
        </motion.div>
      </main>

      <motion.footer 
        className="border-t border-foreground/10 bg-background/80 backdrop-blur-sm"
        initial={fadeIn.initial}
        animate={fadeIn.animate}
        transition={fadeIn.transition}
      >
        <div className="container mx-auto px-4 py-8">
          <p className="text-center text-sm text-foreground/60">
            &copy; {new Date().getFullYear()} {siteConfig.name} created by{" "}
            <Button
              asChild
              variant="link"
              className="h-auto p-0 text-primary underline hover:no-underline"
            >
              <Link href="https://aaryan-dongre.vercel.app/" target="_blank">
                Aaryan Dongre
              </Link>
            </Button>
          </p>
        </div>
      </motion.footer>

      <style jsx global>{`
        :root {
          scroll-behavior: smooth;
        }
      `}</style>
    </div>
  );
}
