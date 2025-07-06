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
    <div className="relative min-h-screen bg-black text-white">
      
      <motion.header 
        className="fixed top-0 z-50 w-full bg-black/90 backdrop-blur-md border-b border-white/10"
        initial={fadeIn.initial}
        animate={fadeIn.animate}
        transition={fadeIn.transition}
      >
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <motion.div whileHover={{ scale: 1.05 }} className="transition-transform">
              <Link href="/" className="text-2xl font-mono font-light text-white tracking-wider">
                BRAIN<span className="text-white/60">DUMP</span>
              </Link>
            </motion.div>
            
            <nav className="hidden md:block">
              <ul className="flex items-center space-x-1">
                {Object.entries(menuItems).map(([href, text]) => (
                  <motion.li key={href} whileHover={{ scale: 1.05 }}>
                    <Button
                      asChild
                      variant="ghost"
                      className="text-sm font-mono text-white/60 hover:text-white hover:bg-white/10 transition-all"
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
                <Button className="bg-white text-black hover:bg-white/90 px-6 py-2 font-mono font-medium border-2 border-white transition-all">
                  SIGN IN
                </Button>
              </DashboardLoginButton>
            </motion.div>
          </div>
        </div>
      </motion.header>

      <main className="pt-20">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          {children}
        </motion.div>
      </main>

      <motion.footer 
        className="border-t border-white/10 bg-black text-white/60"
        initial={fadeIn.initial}
        animate={fadeIn.animate}
        transition={fadeIn.transition}
      >
        <div className="container mx-auto px-6 py-12">
          <div className="text-center">
            <p className="text-sm font-mono">
              &copy; {new Date().getFullYear()} {siteConfig.name} · Made for chaotic minds by{" "}
              <Button
                asChild
                variant="link"
                className="h-auto p-0 text-white hover:text-white/80 font-mono underline-offset-4"
              >
                <Link href="https://aaryan-dongre.vercel.app/" target="_blank">
                  Aaryan Dongre
                </Link>
              </Button>
            </p>
          </div>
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
