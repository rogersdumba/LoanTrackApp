import OneSignal from 'react-onesignal';

const ONESIGNAL_APP_ID = import.meta.env.VITE_ONESIGNAL_APP_ID;

export const initOneSignal = async () => {
  try {
    console.log('Initializing OneSignal with ID:', ONESIGNAL_APP_ID);
    await OneSignal.init({
      appId: ONESIGNAL_APP_ID,
      allowLocalhostAsSecureOrigin: import.meta.env.DEV,
      notifyButton: {
        enable: true,
        prenotify: true,
        showCredit: false,
        text: {
          'tip.state.unsubscribed': 'Subscribe to notifications',
          'tip.state.subscribed': "You're subscribed to notifications",
          'tip.state.blocked': "You've blocked notifications",
          'message.prenotify': 'Click to subscribe to notifications',
          'message.action.subscribed': "Thanks for subscribing!",
          'message.action.subscribing': "Subscribing...",
          'message.action.resubscribed': "You're subscribed to notifications",
          'message.action.unsubscribed': "You won't receive notifications anymore",
          'dialog.main.title': 'Manage Site Notifications',
          'dialog.main.button.subscribe': 'SUBSCRIBE',
          'dialog.main.button.unsubscribe': 'UNSUBSCRIBE',
          'dialog.blocked.title': 'Unblock Notifications',
          'dialog.blocked.message': 'Follow these instructions to allow notifications:'
        }
      },
      welcomeNotification: {
        disable: false,
        title: "LoanTrack",
        message: "Thanks for subscribing!"
      }
    });
    console.log('OneSignal initialized successfully');
  } catch (error) {
    console.error('Error initializing OneSignal:', error);
  }
};

export const setOneSignalExternalId = async (userId: string) => {
  try {
    if (typeof (OneSignal as any).login === 'function') {
      await (OneSignal as any).login(userId);
      console.log('OneSignal External User ID set (via login):', userId);
    } else {
      console.warn('OneSignal.login is not available');
    }
  } catch (error) {
    console.error('Error setting OneSignal External User ID:', error);
  }
};

export const removeOneSignalExternalId = async () => {
  try {
    if (typeof OneSignal.logout === 'function') {
      await OneSignal.logout();
      console.log('OneSignal External User ID removed (via logout)');
    }
  } catch (error) {
    console.error('Error removing OneSignal External User ID:', error);
  }
};

export const updateOneSignalTags = async (tags: Record<string, any>) => {
  try {
    // Convert boolean values to strings/numbers as OneSignal tags prefer strings/numbers
    const formattedTags: Record<string, string> = {};
    Object.entries(tags).forEach(([key, value]) => {
      formattedTags[key] = String(value);
    });
    
    if (typeof (OneSignal as any).sendTags === 'function') {
      await (OneSignal as any).sendTags(formattedTags);
      console.log('OneSignal Tags updated:', formattedTags);
    } else {
      console.warn('OneSignal.sendTags is not available yet');
    }
  } catch (error) {
    console.error('Error updating OneSignal Tags:', error);
  }
};

export const sendNotification = async (userId: string, message: string, title: string = "LoanTrack", tagKey?: string) => {
  try {
    const response = await fetch('/api/notify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        userId,
        message,
        title,
        tagKey
      }),
    });

    const data = await response.json();
    console.log('Notification trigger sent via backend:', data);
  } catch (error) {
    console.error('Error sending notification trigger:', error);
  }
};

