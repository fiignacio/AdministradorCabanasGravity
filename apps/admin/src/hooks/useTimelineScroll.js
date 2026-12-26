import { useEffect, useRef, useState } from 'react';
import { format, startOfMonth } from 'date-fns';

/**
 * Shared timeline navigation hook for Calendar, CarCalendar, and TourCalendar.
 * Provides drag-to-pan, vertical-to-horizontal wheel scroll, and smooth auto-scroll
 * to the start of the active month.
 *
 * @param {Date} currentDate - Active month anchor date.
 * @param {string} dayHeaderPrefix - DOM id prefix for day headers (e.g. 'day-header-').
 * @returns {object} Grid ref, panning flag, and mouse handlers.
 */
export function useTimelineScroll(currentDate, dayHeaderPrefix) {
  const gridRef = useRef(null);
  const [isPanning, setIsPanning] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);

  const handleWrapperMouseDown = (e) => {
    if (!gridRef.current) return;
    setIsPanning(true);
    setStartX(e.pageX - gridRef.current.offsetLeft);
    setScrollLeft(gridRef.current.scrollLeft);
  };

  const handleWrapperMouseMove = (e) => {
    if (!isPanning || !gridRef.current) return;
    e.preventDefault();
    const x = e.pageX - gridRef.current.offsetLeft;
    const walk = (x - startX) * 1.5;
    gridRef.current.scrollLeft = scrollLeft - walk;
  };

  const handleWrapperMouseUpOrLeave = () => {
    setIsPanning(false);
  };

  useEffect(() => {
    const handleWheel = (e) => {
      if (gridRef.current && e.deltaY !== 0) {
        e.preventDefault();
        gridRef.current.scrollLeft += e.deltaY;
      }
    };

    const el = gridRef.current;
    if (!el) return undefined;
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  useEffect(() => {
    if (!gridRef.current) return;
    const firstDay = format(startOfMonth(currentDate), 'yyyy-MM-dd');
    const element = document.getElementById(`${dayHeaderPrefix}${firstDay}`);
    if (element) {
      gridRef.current.scrollTo({
        left: Math.max(0, element.offsetLeft - 220),
        behavior: 'smooth'
      });
    }
  }, [currentDate, dayHeaderPrefix]);

  return {
    gridRef,
    isPanning,
    handleWrapperMouseDown,
    handleWrapperMouseMove,
    handleWrapperMouseUpOrLeave
  };
}
