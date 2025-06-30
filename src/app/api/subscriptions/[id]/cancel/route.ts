import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/controllers/auth';
import Razorpay from 'razorpay';
import prisma from '@/lib/controllers/prisma';

const razorpay = new Razorpay({
  key_id: process.env.PRIVATE_RAZORPAY_KEY_ID!,
  key_secret: process.env.PRIVATE_RAZORPAY_SECRET!,
});

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Cancel subscription with Razorpay
    await razorpay.subscriptions.cancel(params.id, true); // true = cancel at period end

    // Update subscription in database
    await prisma.subscription.update({
      where: {
        razorpayId: params.id,
        userId: session.user.id,
      },
      data: {
        cancelAtPeriodEnd: true,
      },
    });

    return NextResponse.json({
      message: 'Subscription cancelled successfully',
    });
  } catch (error) {
    console.error('Error cancelling subscription:', error);
    return NextResponse.json({ error: 'Failed to cancel subscription' }, { status: 500 });
  }
}
