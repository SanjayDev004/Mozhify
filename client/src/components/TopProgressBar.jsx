import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { networkProgress } from '../lib/networkProgress.js';

/**
 * Slim GPU-composited #4ADD82 progress bar pinned to the top viewport edge.
 * Activates on route transitions and in-flight API requests.
 */
export default function TopProgressBar() {
  const location = useLocation();
  const [networkActive, setNetworkActive] = useState(false);
  const [routePulse, setRoutePulse] = useState(false);

  useEffect(() => networkProgress.subscribe(setNetworkActive), []);

  useEffect(() => {
    setRoutePulse(true);
    const timer = setTimeout(() => setRoutePulse(false), 360);
    return () => clearTimeout(timer);
  }, [location.pathname, location.search]);

  const isVisible = networkActive || routePulse;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] overflow-hidden"
    >
      <motion.div
        className="h-full w-full origin-left bg-[#4ADD82] shadow-[0_0_10px_rgba(74,221,130,0.55)] gpu-accelerated"
        initial={{ scaleX: 0, opacity: 0 }}
        animate={
          isVisible
            ? {
                scaleX: [0.08, 0.72, 0.92],
                opacity: 1,
                transition: {
                  scaleX: { duration: 1.4, ease: [0.22, 1, 0.36, 1] },
                  opacity: { duration: 0.15 },
                },
              }
            : {
                scaleX: 1,
                opacity: 0,
                transition: {
                  scaleX: { duration: 0.2, ease: 'easeOut' },
                  opacity: { duration: 0.25, delay: 0.12 },
                },
              }
        }
      />
    </div>
  );
}
