import { Router, type IRouter } from "express";
import healthRouter from "./health";
import entriesRouter from "./entries";
import tmdbRouter from "./tmdb";
import aiRouter from "./ai";

const router: IRouter = Router();

router.use(healthRouter);
router.use(entriesRouter);
router.use(tmdbRouter);
router.use(aiRouter);

export default router;
