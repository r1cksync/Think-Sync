import { Router } from 'express';
import { z } from 'zod';
import { CognitoIdentityProviderClient, InitiateAuthCommand, SignUpCommand, ConfirmSignUpCommand, ForgotPasswordCommand, ConfirmForgotPasswordCommand, ResendConfirmationCodeCommand } from '@aws-sdk/client-cognito-identity-provider';
import { prisma } from '../../db/prisma';
import { HttpError } from '../middleware/error-handler';

export const authRouter: Router = Router();

const region = process.env.AWS_REGION ?? 'us-east-1';
const cognito = new CognitoIdentityProviderClient({ region });
const ClientId = process.env.COGNITO_CLIENT_ID;

const SignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  fullName: z.string().min(2),
  orgName: z.string().min(2).optional(),
});

authRouter.post('/signup', async (req, res, next) => {
  try {
    const body = SignupSchema.parse(req.body);
    if (!ClientId) throw new HttpError(500, 'cognito not configured');
    const out = await cognito.send(
      new SignUpCommand({
        ClientId,
        Username: body.email,
        Password: body.password,
        UserAttributes: [
          { Name: 'email', Value: body.email },
          { Name: 'name', Value: body.fullName },
        ],
      }),
    );
    res.json({ userSub: out.UserSub, codeDelivery: out.CodeDeliveryDetails });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/confirm', async (req, res, next) => {
  try {
    const { email, code } = z.object({ email: z.string().email(), code: z.string() }).parse(req.body);
    if (!ClientId) throw new HttpError(500, 'cognito not configured');
    await cognito.send(new ConfirmSignUpCommand({ ClientId, Username: email, ConfirmationCode: code }));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const { email, password } = z.object({ email: z.string().email(), password: z.string() }).parse(req.body);
    if (!ClientId) throw new HttpError(500, 'cognito not configured');
    const out = await cognito.send(
      new InitiateAuthCommand({
        AuthFlow: 'USER_PASSWORD_AUTH',
        ClientId,
        AuthParameters: { USERNAME: email, PASSWORD: password },
      }),
    );
    res.json({
      accessToken: out.AuthenticationResult?.AccessToken,
      idToken: out.AuthenticationResult?.IdToken,
      refreshToken: out.AuthenticationResult?.RefreshToken,
      expiresIn: out.AuthenticationResult?.ExpiresIn,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = z.object({ refreshToken: z.string() }).parse(req.body);
    if (!ClientId) throw new HttpError(500, 'cognito not configured');
    const out = await cognito.send(
      new InitiateAuthCommand({
        AuthFlow: 'REFRESH_TOKEN_AUTH',
        ClientId,
        AuthParameters: { REFRESH_TOKEN: refreshToken },
      }),
    );
    res.json({
      accessToken: out.AuthenticationResult?.AccessToken,
      idToken: out.AuthenticationResult?.IdToken,
      expiresIn: out.AuthenticationResult?.ExpiresIn,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    if (!ClientId) throw new HttpError(500, 'cognito not configured');
    await cognito.send(new ForgotPasswordCommand({ ClientId, Username: email }));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/reset-password', async (req, res, next) => {
  try {
    const { email, code, password } = z
      .object({ email: z.string().email(), code: z.string(), password: z.string().min(8) })
      .parse(req.body);
    if (!ClientId) throw new HttpError(500, 'cognito not configured');
    await cognito.send(
      new ConfirmForgotPasswordCommand({
        ClientId,
        Username: email,
        ConfirmationCode: code,
        Password: password,
      }),
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/resend-code', async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    if (!ClientId) throw new HttpError(500, 'cognito not configured');
    await cognito.send(new ResendConfirmationCodeCommand({ ClientId, Username: email }));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', async (_req, res) => {
  // Auth middleware not applied here; client uses /api/settings/me for the authed flavor.
  res.status(200).json({ ok: true });
});

void prisma; // touched for typing
