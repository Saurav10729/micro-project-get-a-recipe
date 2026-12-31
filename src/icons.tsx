const icon = (d: string, fill = false) => ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const heart = 'M12 20.5C5 15.5 2.5 12 2.5 8.5A5 5 0 0 1 12 6.6a5 5 0 0 1 9.5 1.9c0 3.5-2.5 7-9.5 12z';
export const Heart = icon(heart);
export const HeartFull = icon(heart, true);
export const Search = icon('M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5.4-5.4');
export const Calendar = icon('M4 6h16v14H4zM4 10.5h16M8.5 3v4M15.5 3v4');
export const Basket = icon('M3 10h18l-2 10H5zM8 10l3-6M16 10l-3-6');
export const Close = icon('M6 6l12 12M18 6L6 18');
export const Shuffle = icon('M3 7h4l9 10h5M3 17h4l2.5-2.8M13.5 9.6L16 7h5M18.5 4.5L21 7l-2.5 2.5M18.5 14.5L21 17l-2.5 2.5');
export const Check = icon('M4.5 12.5l5 5 10-11');
export const Plus = icon('M12 5v14M5 12h14');
export const Bell = icon('M12 8v5l3 2M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM4 5l3-2.5M20 5l-3-2.5');
export const Pot = icon('M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2 10h20M9 6V3.5M15 6V3.5');
export const Left = icon('M15 5l-7 7 7 7');
export const Right = icon('M9 5l7 7-7 7');
export const Link = icon('M10 14a4 4 0 0 0 5.7 0l3.5-3.5a4 4 0 0 0-5.7-5.7L12 6.3M14 10a4 4 0 0 0-5.7 0l-3.5 3.5a4 4 0 0 0 5.7 5.7l1.5-1.5');
