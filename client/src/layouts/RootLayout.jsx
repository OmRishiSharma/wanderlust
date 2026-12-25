import { Suspense, useEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { LazyMotion, MotionConfig } from "motion/react";
import * as m from "motion/react-m";
import Footer from "../components/layout/Footer.jsx";
import NavBar from "../components/navigation/NavBar.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import ToastProvider from "../components/ui/ToastProvider.jsx";

// the animation engine arrives after the first paint
const motionFeatures = () => import("./motionFeatures.js").then((module) => module.default);

export default function RootLayout() {
    const { pathname, key } = useLocation();

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: "instant" });
    }, [pathname]);

    return (
        <LazyMotion features={motionFeatures} strict>
            <MotionConfig reducedMotion="user">
                <ToastProvider>
                    <a className="skip-link" href="#main">
                        Skip to content
                    </a>
                    <NavBar />
                    <main id="main" tabIndex={-1}>
                        {/* no entrance animation on the first load ("default" key): content shows at once */}
                        <m.div key={pathname} initial={key === "default" ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
                            <Suspense
                                fallback={
                                    <div className="container page">
                                        <Skeleton variant="block" count={2} />
                                    </div>
                                }
                            >
                                <Outlet />
                            </Suspense>
                        </m.div>
                    </main>
                    <Footer />
                </ToastProvider>
            </MotionConfig>
        </LazyMotion>
    );
}
