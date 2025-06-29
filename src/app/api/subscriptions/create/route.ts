import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/controllers/auth';
import Razorpay from 'razorpay';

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
    const { planId, amount } = await req.json();

    // Create subscription with Razorpay
    const subscription = await razorpay.subscriptions.create({
      plan_id: planId,
      customer_notify: 1,
      quantity: 1,
      total_count: planId === 'yearly' ? 1 : 12, // 1 for yearly, 12 for monthly
    });

    return NextResponse.json({
      subscription,
      key: process.env.PRIVATE_RAZORPAY_KEY_ID,
    });
  } catch (error) {
    console.error('Error creating subscription:', error);
    return NextResponse.json({ error: 'Failed to create subscription' }, { status: 500 });
  }
}
