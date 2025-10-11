# Google Calendar Integration with AI Event Creation

This document explains the Google Calendar integration that uses incremental authorization to access the user's calendar and AI to automatically create events from notes.

## Features

1. **Incremental Authorization**: Request calendar permissions separately from basic Google login
2. **AI Event Detection**: Automatically detect events in note content using AI
3. **Seamless Integration**: Create calendar events directly from note context menu
4. **Smart UI**: Show appropriate permissions states and error handling

## How It Works

### 1. User Authentication Flow

1. **Initial Login**: User logs in with Google using only basic profile and email scopes
2. **Separate Calendar Authorization**: When calendar features are needed, user explicitly grants calendar permissions through incremental authorization
3. **Scope Management**: The system properly tracks which scopes have been granted vs basic account connection
4. **Token Storage**: All tokens are stored and refreshed automatically while maintaining scope separation

### 2. AI Event Extraction

The system uses AI (Gemini 2.0 Flash) to analyze note content and extract:

- Event title/summary
- Event description
- Start date and time
- End date and time (defaults to 1 hour if not specified)
- Time zone information

### 3. Calendar Event Creation

Once an event is detected:

1. AI extracts structured event data
2. Google Calendar API creates the event
3. User receives success notification with link to view in calendar

## API Endpoints

### `/api/integrations/google/calendar/request-permission` (POST)

Initiates incremental authorization flow for calendar permissions.

**Request Body:**

```json
{
  "returnUrl": "/settings" // Optional return URL after authorization
}
```

**Response:**

```json
{
  "authUrl": "https://accounts.google.com/o/oauth2/v2/auth?..."
}
```

### `/api/integrations/google/calendar/callback` (GET)

Handles OAuth callback and token exchange.

**Query Parameters:**

- `code`: Authorization code from Google
- `state`: JSON-encoded state with userId and returnUrl

### `/api/integrations/google/calendar/status` (GET)

Check if user has calendar permissions.

**Response:**

```json
{
  "isConnected": true,
  "hasCalendarAccess": true
}
```

### `/api/integrations/google/calendar/create-event` (POST)

Create calendar event from note using AI.

**Request Body:**

```json
{
  "noteId": "uuid-of-note"
}
```

**Response:**

```json
{
  "success": true,
  "event": {
    /* Google Calendar Event Object */
  },
  "extractedData": {
    "summary": "Meeting with John",
    "description": "Discuss project proposal",
    "start": {
      "dateTime": "2025-10-05T14:00:00-04:00",
      "timeZone": "America/New_York"
    },
    "end": {
      "dateTime": "2025-10-05T15:00:00-04:00",
      "timeZone": "America/New_York"
    }
  }
}
```

## UI Components

### Settings Page

- Shows Google account connection status
- Displays calendar permission status
- Provides buttons to connect/disconnect and grant calendar access

### Note Context Menu

- "Create Event" button appears in right-click menu for each note
- Button handles permission checking and error states
- Shows loading states and success/error notifications

### Calendar Event Button Component

- Reusable component for creating events from notes
- Handles all error states (no permissions, no event detected, API errors)
- Provides helpful user guidance

## Error Handling

The system gracefully handles various error scenarios:

1. **No Calendar Access**: Redirects to settings to grant permissions
2. **No Event Detected**: Informs user that note doesn't contain event details
3. **Expired Access**: Prompts user to reconnect Google account
4. **API Limits**: Shows rate limiting message
5. **Network Errors**: Generic error with retry suggestion

## Example Note Content for Event Creation

The AI can detect events from natural language like:

- "Meeting with John tomorrow at 2 PM to discuss the project proposal"
- "Lunch with Sarah on Friday, October 5th at 12:30 PM at Cafe Central"
- "Doctor appointment next Monday at 10:00 AM"
- "Team standup every Tuesday at 9:15 AM"

## Environment Variables Required

```env
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
NEXTAUTH_URL=your_app_url
```

## Database Changes

The integration uses the existing `Account` table with these important fields:

- `access_token`: Google access token
- `refresh_token`: Google refresh token
- `expires_at`: Token expiration timestamp
- `scope`: OAuth scopes granted (includes calendar scope after incremental auth)

## Security Considerations

1. **Minimal Scope**: Only requests calendar access when needed
2. **Token Refresh**: Automatically refreshes expired tokens
3. **Scope Validation**: Verifies calendar scope before API calls
4. **Error Boundaries**: Fails gracefully without breaking app functionality

## Testing the Integration

1. Set up Google OAuth credentials in Google Cloud Console
2. Add calendar scope to OAuth consent screen
3. Configure environment variables
4. Test the complete flow:
   - **Basic Login**: Log in with Google (should NOT ask for calendar permissions)
   - **Verify Separation**: In Settings, see Google Account "Connected" but Calendar shows "Grant Access"
   - **Calendar Authorization**: Click "Grant Access" (should redirect to Google for calendar-specific permissions)
   - **Verify Success**: After granting, both Google Account and Calendar should show as connected
   - **Test Event Creation**: Create a note with event details, right-click and select "Create Event"
   - **Verify in Calendar**: Check that event appears in Google Calendar

### Expected Behavior

- **First Login**: Only asks for profile/email permissions
- **Settings Page**: Shows Google Account connected, Calendar permissions separate
- **Calendar Request**: Separate OAuth flow specifically for calendar access
- **Proper Scope Tracking**: System correctly identifies which permissions are granted
