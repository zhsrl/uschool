"use client";

import { useEffect, useState } from "react";

const random = (min: number, max: number) => min + Math.random() * (max - min);
const place = () => ({ x: random(2, 98), y: random(4, 86) });

/** Водяной знак: кто смотрит и когда. Переезжает каждые 15–30 секунд. */
export function Watermark({ viewer }: { viewer: string }) {
  const [now, setNow] = useState(() => new Date());
  const [position, setPosition] = useState(place);

  useEffect(() => {
    const clock = setInterval(() => setNow(new Date()), 1000);
    let timer: ReturnType<typeof setTimeout>;
    const move = () => {
      timer = setTimeout(() => {
        setPosition(place());
        move();
      }, random(15_000, 30_000));
    };
    move();
    return () => {
      clearInterval(clock);
      clearTimeout(timer);
    };
  }, []);

  return (
    <div
      data-watermark
      aria-hidden="true"
      style={{ "--wm-x": `${position.x}%`, "--wm-y": `${position.y}%` }}
    >
      {viewer}
      <br />
      {now.toLocaleString("ru-RU")}
    </div>
  );
}
