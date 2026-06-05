import { PrismaClient, ProductStatus, Role, DiscountType } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('Password123!', 12);

  await prisma.user.upsert({
    where: { email: 'admin@gearnest.dev' },
    update: {},
    create: {
      email: 'admin@gearnest.dev',
      passwordHash,
      firstName: 'Ada',
      lastName: 'Admin',
      role: Role.ADMIN,
      verifiedAt: new Date()
    }
  });

  await prisma.user.upsert({
    where: { email: 'player@gearnest.dev' },
    update: {},
    create: {
      email: 'player@gearnest.dev',
      passwordHash,
      firstName: 'Riley',
      lastName: 'Stone',
      verifiedAt: new Date()
    }
  });

  const keyboards = await prisma.category.upsert({
    where: { slug: 'mechanical-keyboards' },
    update: {},
    create: {
      name: 'Mechanical Keyboards',
      slug: 'mechanical-keyboards',
      description: 'Hot-swappable boards, switches, and compact layouts.'
    }
  });

  const audio = await prisma.category.upsert({
    where: { slug: 'gaming-audio' },
    update: {},
    create: {
      name: 'Gaming Audio',
      slug: 'gaming-audio',
      description: 'Headsets, microphones, and low-latency audio gear.'
    }
  });

  const products = [
    {
      sku: 'GK-75-ASH',
      name: 'Astra 75 Hot-Swap Keyboard',
      slug: 'astra-75-hot-swap-keyboard',
      description:
        'Compact aluminum gaming keyboard with gasket mount, RGB, and tri-mode wireless.',
      price: '149.00',
      compareAtPrice: '179.00',
      categoryId: keyboards.id,
      quantity: 24,
      lowStockThreshold: 6,
      imageUrl: 'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef'
    },
    {
      sku: 'GH-ZERO-WL',
      name: 'ZeroLag Wireless Headset',
      slug: 'zerolag-wireless-headset',
      description:
        'Lightweight headset with 2.4GHz wireless, detachable mic, and 40-hour battery.',
      price: '119.00',
      compareAtPrice: null,
      categoryId: audio.id,
      quantity: 18,
      lowStockThreshold: 5,
      imageUrl: 'https://images.unsplash.com/photo-1599669454699-248893623440'
    },
    {
      sku: 'KS-TACTILE-90',
      name: 'Tactile Switch Pack 90',
      slug: 'tactile-switch-pack-90',
      description:
        'Factory-lubed tactile switches tuned for fast actuation and clean feedback.',
      price: '39.00',
      compareAtPrice: null,
      categoryId: keyboards.id,
      quantity: 8,
      lowStockThreshold: 10,
      imageUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3'
    }
  ];

  for (const product of products) {
    await prisma.product.upsert({
      where: { sku: product.sku },
      update: {
        name: product.name,
        price: product.price,
        compareAtPrice: product.compareAtPrice,
        status: ProductStatus.ACTIVE,
        inventory: {
          upsert: {
            update: {
              quantity: product.quantity,
              lowStockThreshold: product.lowStockThreshold
            },
            create: {
              quantity: product.quantity,
              lowStockThreshold: product.lowStockThreshold
            }
          }
        }
      },
      create: {
        sku: product.sku,
        name: product.name,
        slug: product.slug,
        description: product.description,
        price: product.price,
        compareAtPrice: product.compareAtPrice,
        status: ProductStatus.ACTIVE,
        categoryId: product.categoryId,
        images: {
          create: {
            url: product.imageUrl,
            alt: product.name,
            position: 0
          }
        },
        inventory: {
          create: {
            quantity: product.quantity,
            lowStockThreshold: product.lowStockThreshold
          }
        }
      }
    });
  }

  await prisma.coupon.upsert({
    where: { code: 'GEAR10' },
    update: {},
    create: {
      code: 'GEAR10',
      type: DiscountType.PERCENTAGE,
      value: '10',
      minOrder: '50',
      maxDiscount: '25',
      usageLimit: 200,
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
    }
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
