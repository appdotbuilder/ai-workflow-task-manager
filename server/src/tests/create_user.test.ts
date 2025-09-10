import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type CreateUserInput } from '../schema';
import { createUser } from '../handlers/create_user';
import { eq } from 'drizzle-orm';

// Test input data
const testInput: CreateUserInput = {
  email: 'test@example.com',
  name: 'Test User',
  role: 'user'
};

const adminInput: CreateUserInput = {
  email: 'admin@example.com',
  name: 'Admin User',
  role: 'admin'
};

describe('createUser', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should create a user with user role', async () => {
    const result = await createUser(testInput);

    // Basic field validation
    expect(result.email).toEqual('test@example.com');
    expect(result.name).toEqual('Test User');
    expect(result.role).toEqual('user');
    expect(result.id).toBeDefined();
    expect(typeof result.id).toBe('number');
    expect(result.id).toBeGreaterThan(0);
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should create a user with admin role', async () => {
    const result = await createUser(adminInput);

    expect(result.email).toEqual('admin@example.com');
    expect(result.name).toEqual('Admin User');
    expect(result.role).toEqual('admin');
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should save user to database', async () => {
    const result = await createUser(testInput);

    // Query using proper drizzle syntax
    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, result.id))
      .execute();

    expect(users).toHaveLength(1);
    expect(users[0].email).toEqual('test@example.com');
    expect(users[0].name).toEqual('Test User');
    expect(users[0].role).toEqual('user');
    expect(users[0].created_at).toBeInstanceOf(Date);
    expect(users[0].updated_at).toBeInstanceOf(Date);
  });

  it('should generate unique IDs for multiple users', async () => {
    const user1 = await createUser(testInput);
    const user2 = await createUser({
      ...adminInput,
      email: 'different@example.com'
    });

    expect(user1.id).not.toEqual(user2.id);
    expect(user1.id).toBeGreaterThan(0);
    expect(user2.id).toBeGreaterThan(0);
  });

  it('should enforce email uniqueness constraint', async () => {
    // Create first user
    await createUser(testInput);

    // Attempt to create second user with same email
    await expect(createUser(testInput)).rejects.toThrow(/duplicate key value/i);
  });

  it('should handle different valid email formats', async () => {
    const emailVariations = [
      { ...testInput, email: 'user.name@domain.com' },
      { ...testInput, email: 'user+tag@domain.co.uk' },
      { ...testInput, email: 'user123@subdomain.domain.org' }
    ];

    for (const input of emailVariations) {
      const result = await createUser(input);
      expect(result.email).toEqual(input.email);
      expect(result.id).toBeDefined();
    }
  });

  it('should preserve exact name formatting', async () => {
    const nameVariations = [
      { ...testInput, name: 'John Doe' },
      { ...testInput, name: 'Jane O\'Connor', email: 'jane@example.com' },
      { ...testInput, name: 'José María García', email: 'jose@example.com' },
      { ...testInput, name: 'Dr. Smith PhD', email: 'smith@example.com' }
    ];

    for (const input of nameVariations) {
      const result = await createUser(input);
      expect(result.name).toEqual(input.name);
      expect(result.id).toBeDefined();
    }
  });

  it('should set timestamps correctly', async () => {
    const beforeCreation = new Date();
    const result = await createUser(testInput);
    const afterCreation = new Date();

    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
    expect(result.created_at >= beforeCreation).toBe(true);
    expect(result.created_at <= afterCreation).toBe(true);
    expect(result.updated_at >= beforeCreation).toBe(true);
    expect(result.updated_at <= afterCreation).toBe(true);
  });
});