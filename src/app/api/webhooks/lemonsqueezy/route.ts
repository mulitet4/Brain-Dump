import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { LEMON_SQUEEZY_CONFIG } from '@/lib/controllers/subscriptions';
import { 
  createSubscriptionRecord, 
  updateSubscriptionRecord 
} from '@/lib/controllers/subscriptions';

/**
 * Verify webhook signature
 */
function verifyWebhookSignature(rawBody: string, signature: string): boolean {
  const hmac = crypto.createHmac('sha256', LEMON_SQUEEZY_CONFIG.webhookSecret);
  hmac.update(rawBody, 'utf8');
  const digest = hmac.digest('hex');
  
  return signature === digest;
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-signature');

    if (!signature) {
      return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
    }

    // Verify webhook signature
    if (!verifyWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const { meta, data } = payload;

    // Log webhook event
    console.log('Received webhook:', meta.event_name, data.id);

    // Handle different event types
    switch (meta.event_name) {
      case 'subscription_created':
        await handleSubscriptionCreated(data, meta.custom_data);
        break;
      
      case 'subscription_updated':
        await handleSubscriptionUpdated(data);
        break;
      
      case 'subscription_cancelled':
        await handleSubscriptionUpdated(data);
        break;
      
      case 'subscription_resumed':
        await handleSubscriptionUpdated(data);
        break;
      
      case 'subscription_expired':
        await handleSubscriptionUpdated(data);
        break;
      
      case 'subscription_paused':
        await handleSubscriptionUpdated(data);
        break;
      
      case 'subscription_unpaused':
        await handleSubscriptionUpdated(data);
        break;

      default:
        console.log('Unhandled webhook event:', meta.event_name);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Webhook error:', error);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}

async function handleSubscriptionCreated(subscriptionData: any, customData: any) {
  try {
    const { subscription, error } = await createSubscriptionRecord(subscriptionData, customData);
    
    if (error) {
      console.error('Error creating subscription:', error);
      return;
    }
    
    console.log('Subscription created:', subscription?.id);
  } catch (error) {
    console.error('Error handling subscription_created:', error);
  }
}

async function handleSubscriptionUpdated(subscriptionData: any) {
  try {
    const { subscription, error } = await updateSubscriptionRecord(subscriptionData);
    
    if (error) {
      console.error('Error updating subscription:', error);
      return;
    }
    
    console.log('Subscription updated:', subscription?.id);
  } catch (error) {
    console.error('Error handling subscription update:', error);
  }
}
