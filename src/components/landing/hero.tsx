'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

const slides = [
  { src: '/images/landing/hero-industry.jpg', label: 'Manufacturing', position: 'center 40%' },
  { src: '/images/landing/hero-energy.jpg', label: 'Renewable energy', position: 'center 55%' },
  { src: '/images/landing/hero-towers.jpg', label: 'Real estate', position: 'center 30%' },
];

const SLIDE_MS = 7000;

export function LuxHero() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % slides.length), SLIDE_MS);
    return () => clearInterval(t);
  }, [reduce]);

  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <section className="relative isolate flex min-h-[100svh] items-end overflow-hidden grain">
      {/* Photography */}
      <div className="absolute inset-0 -z-20">
        <AnimatePresence initial={false}>
          <motion.div
            key={index}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.8, ease: 'easeInOut' }}
          >
            <Image
              src={slides[index].src}
              alt=""
              fill
              priority={index === 0}
              sizes="100vw"
              className="kenburns object-cover"
              style={{ objectPosition: slides[index].position }}
            />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Cinematic grading */}
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_70%_35%,transparent_0%,hsl(var(--lux-ink)/0.45)_75%)]" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[hsl(var(--lux-ink))] via-[hsl(var(--lux-ink)/0.35)] to-[hsl(var(--lux-ink)/0.25)]" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[hsl(var(--lux-ink)/0.85)] via-[hsl(var(--lux-ink)/0.35)] to-transparent" />

      <div className="mx-auto w-full max-w-7xl px-6 pb-20 pt-40 lg:px-10 lg:pb-28">
        <motion.p
          className="eyebrow"
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, ease, delay: 0.2 }}
        >
          Equity &amp; share crowdfunding
        </motion.p>

        <motion.h1
          className="font-display mt-6 max-w-4xl text-[2.9rem] leading-[1.02] sm:text-6xl lg:text-[5.6rem]"
          initial={reduce ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.2, ease, delay: 0.35 }}
        >
          Own part of the companies
          <span className="block italic text-[hsl(var(--lux-gold-soft))]">you believe in.</span>
        </motion.h1>

        <motion.p
          className="mt-8 max-w-xl text-base leading-relaxed text-[hsl(var(--lux-text)/0.78)] sm:text-lg"
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.1, ease, delay: 0.55 }}
        >
          Whether it is your first investment or one of many, 3JN Fund lets you buy real equity in
          carefully reviewed private businesses, on clear terms, with updates straight from the founders.
        </motion.p>

        <motion.div
          className="mt-10 flex flex-col gap-3 sm:flex-row sm:gap-4"
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.1, ease, delay: 0.7 }}
        >
          <Link href="/projects" className="btn-gold justify-center">
            Explore opportunities <ArrowRight size={16} />
          </Link>
          <Link href="/signup" className="btn-ghost justify-center">
            Raise capital
          </Link>
        </motion.div>

        {/* Slide indicator */}
        <div className="mt-16 hidden items-center gap-8 sm:flex lg:mt-24">
          {slides.map((s, i) => (
            <button
              key={s.label}
              onClick={() => setIndex(i)}
              className="group text-left"
              aria-label={`Show ${s.label}`}
              aria-current={i === index}
            >
              <span className="relative block h-px w-24 overflow-hidden bg-[hsl(var(--lux-text)/0.2)]">
                {i === index && (
                  <motion.span
                    key={`bar-${index}`}
                    className="absolute inset-y-0 left-0 bg-[hsl(var(--lux-gold))]"
                    initial={{ width: reduce ? '100%' : '0%' }}
                    animate={{ width: '100%' }}
                    transition={{ duration: reduce ? 0 : SLIDE_MS / 1000, ease: 'linear' }}
                  />
                )}
              </span>
              <span
                className={`mt-3 block text-[0.68rem] uppercase tracking-[0.22em] transition-colors ${
                  i === index ? 'text-[hsl(var(--lux-text))]' : 'text-[hsl(var(--lux-text)/0.4)] group-hover:text-[hsl(var(--lux-text)/0.7)]'
                }`}
              >
                {s.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
