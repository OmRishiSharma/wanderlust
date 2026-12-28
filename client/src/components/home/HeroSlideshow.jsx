import { useEffect, useState } from "react";
import { sized } from "../../utils/format.js";

const DELAY = 2000;
const photo = (id) => `https://images.unsplash.com/photo-${id}`;
const at = (url, width) => `${sized(url, width)}&q=65`;

const SLIDES = [
    { title: "Go somewhere that stays with you", image: photo("1476514525535-07fb3b4ae5f1") },
    { title: "Wake up right beside the sea", image: photo("1514282401047-d79a71a590e8") },
    { title: "Wander lanes older than any map", image: photo("1493976040374-85c8e12f0c0e") },
    { title: "Stay until the sun has set", image: photo("1570077188670-e3a8d69ac5ff") },
];

const prefersStill = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

export default function HeroSlideshow() {
    const [index, setIndex] = useState(0);
    const [playing, setPlaying] = useState(() => !prefersStill());
    // The other photos are only requested once the first one has arrived.
    const [ready, setReady] = useState(false);

    useEffect(() => {
        if (!playing) return undefined;
        const timer = setTimeout(() => setIndex((i) => (i + 1) % SLIDES.length), DELAY);
        return () => clearTimeout(timer);
    }, [index, playing]);

    return (
        <section className="hero" aria-labelledby="hero-title">
            {SLIDES.map(
                (slide, i) =>
                    (i === 0 || i === index || ready) && (
                        <img
                            key={slide.image}
                            className={i === index ? "slide active" : "slide"}
                            src={at(slide.image, 1600)}
                            srcSet={`${at(slide.image, 800)} 800w, ${at(slide.image, 1600)} 1600w, ${at(slide.image, 2400)} 2400w`}
                            sizes="100vw"
                            alt=""
                            fetchPriority={i === 0 ? "high" : "low"}
                            onLoad={i === 0 ? () => setReady(true) : undefined}
                        />
                    )
            )}
            <div className="container">
                <p className="hero-kicker">Discover, plan, go</p>
                {/* All titles share one grid cell, so the text below never jumps. */}
                <h1 id="hero-title" className="hero-titles">
                    {SLIDES.map((slide, i) => (
                        <span key={slide.title} className={i === index ? "active" : undefined}>
                            {slide.title}
                        </span>
                    ))}
                </h1>
                <p>Honest guides, real guest reviews and a plan you can actually follow.</p>
                <div className="hero-controls">
                    {SLIDES.map((slide, i) => (
                        <button
                            key={slide.title}
                            type="button"
                            className="hero-dot"
                            aria-label={`Show slide ${i + 1} of ${SLIDES.length}`}
                            aria-current={i === index || undefined}
                            onClick={() => {
                                setIndex(i);
                                // Choosing a slide keeps it on screen.
                                setPlaying(false);
                            }}
                        />
                    ))}
                </div>
            </div>
        </section>
    );
}
