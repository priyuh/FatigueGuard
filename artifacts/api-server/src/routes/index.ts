import { Router, type IRouter } from "express";
import healthRouter  from "./health";
import sessionRouter from "./session";
import profileRouter from "./profile";
import smsRouter     from "./sms";

const router: IRouter = Router();

router.use(healthRouter);
router.use(sessionRouter);
router.use(profileRouter);
router.use(smsRouter);

export default router;
