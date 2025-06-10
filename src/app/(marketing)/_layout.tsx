import Link from "next/link";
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

export default function SiteLayout({ children }) {
  return (
    <>
      <header className="fixed top-0 z-50 w-full bg-transparent py-4">
        <div className="container grid grid-cols-2 flex-nowrap items-center justify-between sm:grid-cols-[auto,auto,auto]">
          <HomeButton />
          <nav className="hidden sm:block">
            <ul className="hidden flex-wrap rounded-2xl border border-foreground/30 bg-foreground/5 text-lg font-bold backdrop-blur-xl sm:flex">
              {Object.entries(menuItems).map(([href, text]) => (
                <li key={href} className="md:p-1">
                  <Button
                    asChild
                    className="rounded-xl bg-transparent text-sm text-foreground shadow-none hover:bg-foreground/10"
                  >
                    <Link href={href}>{text}</Link>
                  </Button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="justify-self-end sm:flex sm:gap-4">
            <DashboardLoginButton href="/login">
              Get Started Now
            </DashboardLoginButton>
          </div>
        </div>
      </header>

      <main>{children}</main>

      {/* Spacer grows so the footer can be at bottom on short pages */}
      <div className="flex-grow"></div>

      <footer className="bg-card py-6">
        <p className="max-w-prose place-self-center text-center text-sm leading-6">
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
      </footer>

      <style>{`
        :root {
          scroll-behavior: smooth;
        }
      `}</style>
    </>
  );
}
