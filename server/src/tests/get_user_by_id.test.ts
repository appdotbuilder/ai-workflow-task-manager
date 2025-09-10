import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type CreateUserInput } from '../schema';
import { getUserById } from '../handlers/get_user_by_id';

// Test user data
const testUser: CreateUserInput = {
  email: 'test@example.com',
  name: 'Test User',
  role: 'user'
};

const adminUser: CreateUserInput = {
  email: 'admin@example.com',
  name: 'Admin User',
  role: 'admin'
};

describe('getUserById', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return user when user exists', async () => {
    // Create test user
    const insertResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    
    const createdUser = insertResult[0];
    
    // Get user by ID
    const result = await getUserById(createdUser.id);

    // Verify user data
    expect(result).not.toBeNull();
    expect(result!.id).toEqual(createdUser.id);
    expect(result!.email).toEqual('test@example.com');
    expect(result!.name).toEqual('Test User');
    expect(result!.role).toEqual('user');
    expect(result!.created_at).toBeInstanceOf(Date);
    expect(result!.updated_at).toBeInstanceOf(Date);
  });

  it('should return null when user does not exist', async () => {
    const result = await getUserById(999);
    
    expect(result).toBeNull();
  });

  it('should return admin user with correct role', async () => {
    // Create admin user
    const insertResult = await db.insert(usersTable)
      .values(adminUser)
      .returning()
      .execute();
    
    const createdUser = insertResult[0];
    
    // Get user by ID
    const result = await getUserById(createdUser.id);

    // Verify admin role
    expect(result).not.toBeNull();
    expect(result!.role).toEqual('admin');
    expect(result!.email).toEqual('admin@example.com');
    expect(result!.name).toEqual('Admin User');
  });

  it('should handle multiple users correctly', async () => {
    // Create multiple users
    const user1Result = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    
    const user2Result = await db.insert(usersTable)
      .values(adminUser)
      .returning()
      .execute();

    const user1Id = user1Result[0].id;
    const user2Id = user2Result[0].id;

    // Get first user
    const result1 = await getUserById(user1Id);
    expect(result1).not.toBeNull();
    expect(result1!.email).toEqual('test@example.com');
    expect(result1!.role).toEqual('user');

    // Get second user
    const result2 = await getUserById(user2Id);
    expect(result2).not.toBeNull();
    expect(result2!.email).toEqual('admin@example.com');
    expect(result2!.role).toEqual('admin');

    // Verify they are different users
    expect(result1!.id).not.toEqual(result2!.id);
  });
});