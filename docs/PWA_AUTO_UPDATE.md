# PWA Auto-Update System

This document explains how the PWA (Progressive Web App) auto-update system works in Brain Dump.

## Overview

The PWA auto-update system ensures that users always have the latest version of the app by automatically detecting and installing updates when new deployments are made to Vercel or when new commits are pushed to GitHub.

## Components

### 1. Service Worker (`public/sw-src.js`)

- Built with Workbox for efficient caching and update management
- Automatically generated during build with precache manifest
- Handles cache cleanup and version management
- Configured with `skipWaiting: true` for immediate activation

### 2. PWA Registration (`src/components/app/pwa-register-workbox.tsx`)

- Handles service worker registration and lifecycle events
- Implements intelligent update detection with automatic and manual modes
- Tracks user activity for idle-time updates
- Provides fallback mechanisms for update failures

### 3. Update Hook (`src/hooks/use-pwa-update.ts`)

- Centralizes PWA update logic and state management
- Provides programmatic update checking and installation
- Tracks app version and deployment changes
- Offers clean API for components to interact with updates

### 4. Update Notifications (`src/components/app/pwa-update-notification.tsx`)

- Displays user-friendly update notifications using Sonner toasts
- Provides update now/later options
- Shows success notifications after updates
- Handles automatic update scenarios

### 5. Settings Interface (`src/components/app/pwa-settings.tsx`)

- Allows users to manually check for updates
- Shows current app version and last update check
- Provides update status and controls
- Displays helpful information about the update process

## How It Works

### Automatic Update Detection

1. **Build-time**: Each deployment generates a unique build timestamp (`NEXT_PUBLIC_APP_VERSION`)
2. **Service Worker Generation**: Workbox creates a service worker with a precache manifest containing all static assets
3. **Periodic Checks**: The app checks for updates every 30 minutes using `registration.update()`
4. **Version API**: A `/api/version` endpoint provides deployment information for enhanced update detection

### Update Flow

1. **Detection**: New service worker detected via `updatefound` event
2. **Notification**: User receives a toast notification about available update
3. **User Choice**: User can update immediately or defer
4. **Installation**: Service worker receives `SKIP_WAITING` message and activates
5. **Reload**: Page reloads automatically to use new service worker
6. **Confirmation**: Success notification shown after update completes

### Smart Update Behavior

- **Off-peak Auto-updates**: Updates install automatically during 2 AM - 6 AM
- **Idle Detection**: Updates can auto-install after 5 minutes of inactivity
- **Manual Override**: Users always have control through settings
- **Graceful Fallbacks**: Multiple retry mechanisms for failed updates

## Configuration

### Environment Variables

```bash
NEXT_PUBLIC_APP_VERSION=<build-timestamp>
NEXT_PUBLIC_SW_UPDATE_CHECK_INTERVAL=1800000  # 30 minutes
```

### Next.js Config (`next.config.mjs`)

```javascript
const pwaConfig = {
  skipWaiting: true, // Immediate activation
  cleanupOutdatedCaches: true, // Remove old caches
  swSrc: "public/sw-src.js", // Source file
  sw: "sw.js", // Output file
  register: false, // Manual registration
  // ... additional caching strategies
};
```

### Service Worker Headers

```javascript
// Prevent SW caching
"Cache-Control": "no-cache, no-store, must-revalidate"
"Pragma": "no-cache"
"Expires": "0"
```

## GitHub Actions Integration

The `.github/workflows/pwa-update.yml` workflow:

- Validates service worker generation on every push
- Checks PWA manifest validity
- Creates version tracking files
- Adds PR comments about PWA updates

## Deployment Process

### On Vercel Deploy:

1. Build runs with fresh `BUILD_TIMESTAMP`
2. Service worker generated with new precache manifest
3. Static assets get unique URLs/hashes
4. PWA detects changes within 30 minutes
5. Users receive update notifications

### Update Detection Chain:

```
Vercel Deploy → New Build → SW Update → Client Detection → User Notification → Installation
```

## User Experience

### Automatic Updates

- Happen during off-peak hours (2-6 AM)
- Occur after 5+ minutes of inactivity
- No user interaction required
- Seamless reload and activation

### Manual Updates

- Clear notification with "Update now" button
- Optional "Later" button to defer
- Settings page shows update status
- Manual check button available

### Update Notifications

- **Available**: Blue notification with download icon
- **Installing**: Progress indication with loading state
- **Success**: Green notification confirming update
- **Up to date**: Green status in settings

## Development

### Local Development

- Service worker disabled on localhost to prevent conflicts
- Hot reloading works normally
- PWA features disabled in development mode

### Testing Updates

1. Build the app: `yarn build`
2. Serve locally: `yarn start`
3. Make changes and rebuild
4. Service worker will detect updates

### Debugging

- Check browser DevTools → Application → Service Workers
- Monitor Network tab for SW update requests
- Use `console.log` in service worker for debugging
- Check `/api/version` endpoint for deployment info

## Best Practices

1. **Always test updates** in a staging environment first
2. **Monitor update success rates** via analytics
3. **Provide clear user feedback** during update process
4. **Implement fallback mechanisms** for update failures
5. **Cache critical assets** for offline functionality
6. **Version static assets** to prevent cache issues

## Troubleshooting

### Updates Not Detected

- Check service worker registration in DevTools
- Verify `/api/version` returns new version
- Ensure service worker isn't cached (check headers)
- Try force refresh (Ctrl+Shift+R) to bypass cache

### Update Failures

- Check browser console for errors
- Verify network connectivity
- Clear all site data and reload
- Check for conflicting service workers

### Performance Issues

- Monitor cache size and cleanup frequency
- Optimize precache manifest size
- Use runtime caching judiciously
- Consider lazy loading for non-critical assets

---

## Summary

This PWA auto-update system provides:

- ✅ Automatic update detection and installation
- ✅ User-friendly notification system
- ✅ Smart update timing (off-peak/idle)
- ✅ Manual update controls
- ✅ Comprehensive error handling
- ✅ Development-friendly setup
- ✅ Production-ready deployment integration

The system ensures users always have the latest features and bug fixes while maintaining a smooth, uninterrupted user experience.
