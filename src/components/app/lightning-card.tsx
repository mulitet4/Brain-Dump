'use client';

import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import { useState } from 'react';

interface LightningCardProps {
  onClick: () => void;
  className?: string;
  title?: string;
  subtitle?: string;
  hoverText?: string;
}

/**
 * A stylish interactive card with a lightning icon
 * Used primarily as a button to create a new note
 */
export default function LightningCard({
  onClick,
  className,
  title = '01.',
  subtitle = 'New Note',
  hoverText = 'Create Note'
}: LightningCardProps) {
  const [isClicked, setIsClicked] = useState(false);
  
  const handleClick = () => {
    setIsClicked(true);
    // Delay the onClick to allow for animation
    setTimeout(() => {
      onClick();
    }, 400);
  };
  
  return (
    <motion.div
      className={cn(
        'w-full md:w-80 bg-background border border-accent text-accent-foreground rounded-[1.5em] p-8',
        'cursor-pointer relative transition-all',
        className
      )}
      onClick={handleClick}
      whileHover={{ scale: 0.97 }}
      whileTap={{ scale: 0.9 }}
      animate={isClicked ? {
        width: '100%',
        height: '300px',
        borderRadius: '0.75rem',
        opacity: [1, 0.9, 0.5, 0],
        scale: [1, 1.02, 1.05],
        y: [-5, -10, -15]
      } : {}}
      transition={{
        duration: 0.4,
        ease: "easeInOut"
      }}
    >
      <div className="card-content flex flex-col justify-between gap-5 h-full transition-transform duration-300">
        <div className="card-top flex justify-between">
          <span className="card-title font-bold m-0">{title}</span>
          <p className="font-semibold m-0">{subtitle}</p>
        </div>
        <div className="card-bottom flex justify-between items-end">
          <p className="font-semibold m-0">{hoverText}</p>
          <svg
            width="32"
            viewBox="0 -960 960 960"
            height="32"
            xmlns="http://www.w3.org/2000/svg"
            className="text-accent-foreground"
          >
            <path
              fill="currentColor"
              d="M226-160q-28 0-47-19t-19-47q0-28 19-47t47-19q28 0 47 19t19 47q0 28-19 47t-47 19Zm254 0q-28 0-47-19t-19-47q0-28 19-47t47-19q28 0 47 19t19 47q0 28-19 47t-47 19Zm254 0q-28 0-47-19t-19-47q0-28 19-47t47-19q28 0 47 19t19 47q0 28-19 47t-47 19ZM226-414q-28 0-47-19t-19-47q0-28 19-47t47-19q28 0 47 19t19 47q0 28-19 47t-47 19Zm254 0q-28 0-47-19t-19-47q0-28 19-47t47-19q28 0 47 19t19 47q0 28-19 47t-47 19Zm254 0q-28 0-47-19t-19-47q0-28 19-47t47-19q28 0 47 19t19 47q0 28-19 47t-47 19ZM226-668q-28 0-47-19t-19-47q0-28 19-47t47-19q28 0 47 19t19 47q0 28-19 47t-47 19Zm254 0q-28 0-47-19t-19-47q0-28 19-47t47-19q28 0 47 19t19 47q0 28-19 47t-47 19Zm254 0q-28 0-47-19t-19-47q0-28 19-47t47-19q28 0 47 19t19 47q0 28-19 47t-47 19Z"
            ></path>
          </svg>
        </div>
      </div>
      <div className="card-image absolute w-full h-full top-0 left-0 grid place-items-center pointer-events-none">
        <motion.svg
          width="48"
          viewBox="0 -960 960 960"
          height="48"
          xmlns="http://www.w3.org/2000/svg"
          className="w-16 h-16 text-accent-foreground/80"
          animate={isClicked ? { 
            scale: [1, 1.4, 1.8, 2],
            opacity: [1, 0.9, 0.7, 0],
            x: [0, 50, -50, 100],
            y: [0, -30, -60, -100]
          } : {}}
          transition={{
            duration: 0.35,
            ease: "easeOut"
          }}
        >
          <path
            fill="currentColor"
            d="m393-165 279-335H492l36-286-253 366h154l-36 255Zm-73 85 40-280H160l360-520h80l-40 320h240L400-80h-80Zm153-395Z"
          ></path>
        </motion.svg>
      </div>
    </motion.div>
  );
}
