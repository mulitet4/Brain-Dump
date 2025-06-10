import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Metadata } from "next";
import Image from "next/image";
import {
  Wand,
  Tag,
  MessageCircle,
  FileEdit,
  FolderGit2,
} from "lucide-react";

// Import your images (place them in the public directory)
import background from "@/components/images/background.png";
import screenshot from "@/components/images/screenshot.png";
import gdrive from "@/components/images/gdrive.png";
import { pricingConfig, siteConfig } from "@/lib/config";


export const metadata: Metadata = {
  // metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL),
  title: siteConfig.name,
  description: siteConfig.description
};

const features = {
  analyze: {
    title: 'Create Learning Roadmaps',
    description: 'Generate a learning roadmap to help you understand daunting research papers in a thorough manner.',
    icon: MessageCircle,
    image: screenshot,
  },
  write: {
    title: 'Write Papers (Coming Soon!)',
    description: 'Use our assistant to help write out research papers!',
    icon: FileEdit,
    image: screenshot,
  },
  gdrive: {
    title: 'Google Drive Links',
    description: 'Use publicly available Google Drive links to access your research papers, no need to reupload them!',
    icon: FolderGit2,
    image: gdrive,
  },
};

export default function Home() {
  return (
    <>
      <div className="flex w-full flex-col">
        <div
          className="flex h-[60vh] w-full items-center justify-center rounded-b-3xl md:h-[90vh] md:rounded-b-[5rem]"
          style={{
            backgroundImage: `url(${background.src})`,
            backgroundSize: 'fit',
            backgroundPosition: 'center',
          }}
        >
          <div className="flex flex-col items-center space-y-6 px-12 md:max-w-xl md:space-y-10">
            <h1 className="text-center text-3xl md:text-5xl">
              AI <i>Research Paper</i> Assistant for you
            </h1>
            <h2 className="text-center text-sm md:px-16">
              Generate a learning roadmap to help you understand daunting research papers in a thorough manner.
            </h2>
            <Button asChild>
              <Link
                href="/login"
                className="w-fit bg-foreground text-background ring-4 ring-foreground/40 hover:bg-foreground/85 md:w-fit"
              >
                Get Started Now!
              </Link>
            </Button>
            <div className="hidden md:block md:h-48" />
          </div>
        </div>

        <div className="absolute left-1/2 hidden -translate-x-1/2 transform md:block" style={{ bottom: '-60px' }}>
          <Image
            src={screenshot}
            alt="Dashboard"
            className="mx-auto w-full max-w-6xl rounded-lg shadow-xl ring-4 ring-primary"
            style={{ maxHeight: '50vh' }}
          />
        </div>

        <div id="features" className="hidden h-32 w-full md:block" />

        <div className="relative mx-auto mt-10 w-full max-w-7xl px-4 py-8 md:mt-20 md:py-16">
          <div className="absolute left-1/2 top-1/2 size-3/4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary opacity-20 blur-3xl" />
          <div className="absolute top-12 z-10 size-12 bg-primary blur-3xl" />

          <h2 className="z-10 mb-8 flex items-center justify-center text-2xl font-bold md:mb-12 md:space-x-4 md:text-4xl">
            <Wand />
            <p>Our Features</p>
          </h2>

          {/* Features section */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {Object.entries(features).map(([key, feature]) => (
              <div key={key} className="p-6 rounded-lg border border-foreground/30 hover:bg-foreground/5">
                <feature.icon className="h-8 w-8 mb-4" />
                <h3 className="text-xl font-bold mb-2">{feature.title}</h3>
                <p className="text-gray-600">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>

        <div id="pricing" className="bg-primary px-8 py-12 md:py-48">
          <div className="max-w-7xl mx-auto">
            <h2 className="flex items-center justify-center space-x-2 text-2xl font-bold md:space-x-4 md:text-4xl mb-8">
              <Tag />
              <p>Pricing</p>
            </h2>

            <p className="text-center mt-2 font-semibold">
              Get 20 FREE credits to test out our product when you sign up!
            </p>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-8 justify-items-center">
              {Object.entries(pricingConfig.plans).map(([key, package_]) => (
                <div key={key} className="w-full max-w-sm rounded-3xl bg-foreground p-8 text-background">
                  <h3 className="text-xl font-bold mb-2">{package_.name}</h3>
                  <p className="text-3xl font-bold mb-4">₹{package_.price}</p>
                  {/* <p className="mb-6">{package_.credits} credits</p> */}
                  <Button asChild className="w-full">
                    <Link href="/settings/billing">Get Started</Link>
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-foreground text-background px-4 py-48">
          <div className="max-w-4xl mx-auto text-center">
            <h2 className="text-3xl font-bold mb-6">
              Ready to unlock the full potential of your documents?
            </h2>
            <p className="mb-8 text-gray-300">
              Join us today for your pdf analysis needs.
            </p>
            <Button asChild className="bg-primary text-foreground hover:bg-primary/90">
              <Link href="/login">Get Started Now!</Link>
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
