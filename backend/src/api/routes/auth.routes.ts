import { Router } from 'express';
import {
  getMe,
  handleGoogleCallback,
  logout,
  redirectToGoogle,
} from '../controllers/auth.controller';
import { authenticate } from '../middlewares/authenticate';

export const authRouter = Router();

authRouter.get('/google', redirectToGoogle);
authRouter.get('/google/callback', handleGoogleCallback);
authRouter.get('/me', authenticate, getMe);
authRouter.post('/logout', logout);
