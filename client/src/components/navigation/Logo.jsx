export default function Logo() {
    return (
        <>
            <svg className="brand-mark" viewBox="0 0 36 36" aria-hidden="true" focusable="false">
                <path d="M18 2C10.27 2 4 8.27 4 16c0 8.2 9.8 16 13.1 18.2.55.4 1.25.4 1.8 0C22.2 32 32 24.2 32 16 32 8.27 25.73 2 18 2Z" fill="#fe424d" />
                <circle cx="18" cy="10.5" r="2.2" fill="#fff" />
                <path d="M10.5 17.5l3 4.7 4.5-6.6 4.5 6.6 3-4.7" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="brand-text">Wanderlust</span>
        </>
    );
}
