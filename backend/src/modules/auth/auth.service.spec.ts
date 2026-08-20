import { UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { PrismaService } from '../../prisma/prisma.service';

// argon2 is a native module, so it is replaced wholesale rather than spied on.
jest.mock('argon2', () => ({
  hash: jest.fn().mockResolvedValue('hashed'),
  verify: jest.fn().mockResolvedValue(true),
}));

describe('AuthService', () => {
  let service: AuthService;
  const prisma = {
    user: { findUnique: jest.fn(), update: jest.fn() },
    refreshToken: { create: jest.fn(), updateMany: jest.fn() },
  };
  const jwt = { signAsync: jest.fn().mockResolvedValue('token'), decode: jest.fn() };
  const config = { get: jest.fn().mockReturnValue('secret') };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwt },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();
    service = moduleRef.get(AuthService);
  });

  it('rejects login for a non-existent user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.login({ email: 'no@one.com', password: 'x' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects login for an inactive user', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: '1', isActive: false, passwordHash: 'h' });
    await expect(
      service.login({ email: 'a@b.com', password: 'x' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('does not reveal whether an email exists on forgot-password', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    const res = await service.forgotPassword({ email: 'ghost@vsms.local' });
    expect(res.message).toMatch(/if the account exists/i);
  });

  it('gives every issued token a unique jti so rotation can revoke the old one', async () => {
    // Without a jti, two tokens signed in the same second are byte-identical, so the
    // rotated-away refresh token still hashes to a live row and stays usable.
    prisma.user.findUnique.mockResolvedValue({ id: '1', isActive: true, passwordHash: 'h' });
    prisma.user.update.mockResolvedValue({ id: '1' });
    jwt.decode.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 });

    await service.login({ email: 'a@b.com', password: 'x' });
    await service.login({ email: 'a@b.com', password: 'x' });

    const jtis = jwt.signAsync.mock.calls.map((c) => (c[0] as { jti?: string }).jti);
    expect(jtis).toHaveLength(4); // 2 logins x (access + refresh)
    expect(jtis.every(Boolean)).toBe(true);
    expect(new Set(jtis).size).toBe(4);
  });
});
