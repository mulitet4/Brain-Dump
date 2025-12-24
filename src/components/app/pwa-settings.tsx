"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { usePWAUpdate, getAppVersion } from "@/hooks/use-pwa-update";
import { RefreshCw, Download, CheckCircle } from "lucide-react";

/**
 * PWA Settings Component
 * Displays app version and provides manual update controls
 */
export default function PWASettings() {
  const {
    isUpdateAvailable,
    isUpdating,
    isCheckingForUpdate,
    checkForUpdate,
    installUpdate,
    lastUpdateCheck,
  } = usePWAUpdate();

  const appVersion = getAppVersion();

  const formatUpdateTime = (date: Date | null): string => {
    if (!date) return "Never";

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins} minutes ago`;

    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} hours ago`;

    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} days ago`;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          App Updates
          {isUpdateAvailable && (
            <Badge
              variant="secondary"
              className="bg-blue-500/10 text-blue-600 dark:text-blue-400"
            >
              Update Available
            </Badge>
          )}
        </CardTitle>
        <CardDescription>
          Manage app updates and check for new versions
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Current Version</p>
            <p className="text-sm text-muted-foreground">
              Build {appVersion.slice(-8)}
            </p>
          </div>
          <Badge variant="outline" className="font-mono text-xs">
            v{appVersion.slice(-8)}
          </Badge>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Last Update Check</p>
            <p className="text-sm text-muted-foreground">
              {formatUpdateTime(lastUpdateCheck)}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={checkForUpdate}
            disabled={isCheckingForUpdate}
            className="flex items-center gap-2"
          >
            <RefreshCw
              className={`h-3 w-3 ${isCheckingForUpdate ? "animate-spin" : ""}`}
            />
            {isCheckingForUpdate ? "Checking..." : "Check Now"}
          </Button>
        </div>

        {isUpdateAvailable && (
          <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-blue-700 dark:text-blue-300">
                  Update Available
                </p>
                <p className="text-sm text-blue-600 dark:text-blue-400">
                  A new version is ready to install
                </p>
              </div>
              <Button
                onClick={installUpdate}
                disabled={isUpdating}
                className="flex items-center gap-2"
                size="sm"
              >
                <Download className="h-3 w-3" />
                {isUpdating ? "Installing..." : "Install Now"}
              </Button>
            </div>
          </div>
        )}

        {!isUpdateAvailable && lastUpdateCheck && (
          <div className="p-3 bg-green-500/10 border border-green-500/20 rounded-lg">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-600 dark:text-green-400" />
              <p className="text-sm font-medium text-green-700 dark:text-green-300">
                Up to date
              </p>
            </div>
            <p className="text-sm text-green-600 dark:text-green-400 mt-1">
              You&apos;re using the latest version of Brain Dump
            </p>
          </div>
        )}

        <div className="text-xs text-muted-foreground space-y-1">
          <p>• Updates are checked automatically every 30 minutes</p>
          <p>
            • Critical updates may install automatically during idle periods
          </p>
          <p>• The app will reload to apply updates</p>
        </div>
      </CardContent>
    </Card>
  );
}
