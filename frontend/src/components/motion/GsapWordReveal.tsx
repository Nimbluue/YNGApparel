import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useRef } from 'react';

gsap.registerPlugin(ScrollTrigger);

export interface GsapWordRevealProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  id?: string;
  className?: string;
  delay?: number;
  stagger?: number;
  start?: string;
  immediate?: boolean;
}

/**
 * Masked word-by-word reveal berbasis GSAP + ScrollTrigger (`useGSAP`).
 * Kata muncul dari `yPercent: 115, opacity: 0, rotate: 1.5` -> `0, 1, 0` (`power4.out`).
 * Menghormati `prefers-reduced-motion: reduce` dan otomatis membersihkan context saat unmount.
 */
export function GsapWordReveal({
  text,
  as: Tag = 'h2',
  id,
  className,
  delay = 0,
  stagger = 0.065,
  start = 'top 84%',
  immediate = false,
}: GsapWordRevealProps) {
  const containerRef = useRef<HTMLHeadingElement & HTMLParagraphElement & HTMLSpanElement>(null);
  const words = text.trim().split(/\s+/).filter(Boolean);

  useGSAP(
    () => {
      const container = containerRef.current;
      if (!container) return;

      const wordEls = container.querySelectorAll<HTMLElement>('[data-gsap-word]');
      if (wordEls.length === 0) return;

      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          wordEls,
          { yPercent: 115, opacity: 0, rotate: 1.5 },
          {
            yPercent: 0,
            opacity: 1,
            rotate: 0,
            duration: 0.9,
            stagger,
            delay,
            ease: 'power4.out',
            clearProps: 'transform,willChange',
            ...(immediate
              ? {}
              : {
                  scrollTrigger: {
                    trigger: container,
                    start,
                    once: true,
                  },
                }),
          }
        );
      });

      return () => mm.revert();
    },
    {
      scope: containerRef,
      dependencies: [text, immediate, delay, stagger, start],
      revertOnUpdate: true,
    }
  );

  return (
    <Tag ref={containerRef} id={id} aria-label={text} className={className}>
      {words.map((word, index) => (
        <span
          key={`${word}-${index}`}
          aria-hidden="true"
          className="-mb-[0.1em] mr-[0.26em] inline-block overflow-hidden pb-[0.1em] align-bottom last:mr-0"
        >
          <span data-gsap-word className="inline-block will-change-transform">
            {word}
          </span>
        </span>
      ))}
    </Tag>
  );
}
