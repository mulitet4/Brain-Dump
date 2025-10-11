"use client";

// Force dynamic rendering - opt out of prerendering
export const dynamic = "force-dynamic";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="container mx-auto p-6 max-w-6xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold instrument-serif-regular">
          Settings
        </h1>
      </div>

      {/* Content */}
      <div className="mt-8">{children}</div>
    </div>
  );
}
