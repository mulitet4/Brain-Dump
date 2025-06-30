import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/controllers/auth';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import prisma from '@/lib/controllers/prisma';

const razorpay = new Razorpay({
  key_id: process.env.PRIVATE_RAZORPAY_KEY_ID!,
  key_secret: process.env.PRIVATE_RAZORPAY_SECRET!,
});

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const {
      razorpay_payment_id,
      razorpay_subscription_id,
      razorpay_signature,
    } = await req.json();

    // Verify the payment signature
    const body = razorpay_payment_id + '|' + razorpay_subscription_id;
    const expectedSignature = crypto
      .createHmac('sha256', process.env.PRIVATE_RAZORPAY_SECRET!)
      .update(body.toString())
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    // Get subscription details from Razorpay
    const subscriptionDetails = await razorpay.subscriptions.fetch(razorpay_subscription_id);

    // Save subscription to database
    const subscription = await prisma.subscription.create({
      data: {
        razorpayId: razorpay_subscription_id,
        customerId: subscriptionDetails.customer_id,
        planId: subscriptionDetails.plan_id,
        status: subscriptionDetails.status,
        currentPeriodStart: new Date(subscriptionDetails.current_start * 1000),
        currentPeriodEnd: new Date(subscriptionDetails.current_end * 1000),
        userId: session.user.id,
      },
    });

    return NextResponse.json({
      message: 'Payment verified successfully',
      subscription,
    });
  } catch (error) {
    console.error('Error verifying payment:', error);
    return NextResponse.json({ error: 'Failed to verify payment' }, { status: 500 });
  }
}
