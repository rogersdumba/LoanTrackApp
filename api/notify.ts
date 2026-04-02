import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(
  request: VercelRequest,
  response: VercelResponse
) {
  if (request.method !== 'POST') {
    return response.status(405).json({ error: 'Method Not Allowed' });
  }

  const { userId, message, title = "LoanTrack", tagKey } = request.body;

  const REST_API_KEY = process.env.ONESIGNAL_REST_API_KEY;
  const APP_ID = process.env.VITE_ONESIGNAL_APP_ID;

  if (!REST_API_KEY || !APP_ID) {
    console.error('Missing OneSignal environment variables');
    return response.status(500).json({ error: 'Server configuration error' });
  }

  const notificationBody: any = {
    app_id: APP_ID,
    include_external_user_ids: [userId],
    contents: { "en": message },
    headings: { "en": title }
  };

  if (tagKey) {
    notificationBody.filters = [
      { field: "tag", key: tagKey, relation: "=", value: "true" }
    ];
  }

  try {
    const osResponse = await fetch('https://onesignal.com/api/v1/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Authorization': `Basic ${REST_API_KEY}`
      },
      body: JSON.stringify(notificationBody)
    });

    const data = await osResponse.json();
    return response.status(200).json(data);
  } catch (error) {
    console.error('Error in notify function:', error);
    return response.status(500).json({ error: 'Failed to send notification' });
  }
}
