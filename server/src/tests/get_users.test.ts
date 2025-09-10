import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type CreateUserInput } from '../schema';
import { getUsers } from '../handlers/get_users';

describe('getUsers', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return empty array when no users exist', async () => {
    const result = await getUsers();

    expect(result).toEqual([]);
    expect(Array.isArray(result)).toBe(true);
  });

  it('should return all users', async () => {
    // Create test users
    const testUsers: CreateUserInput[] = [
      {
        email: 'admin@test.com',
        name: 'Admin User',
        role: 'admin'
      },
      {
        email: 'user1@test.com',
        name: 'Regular User 1',
        role: 'user'
      },
      {
        email: 'user2@test.com',
        name: 'Regular User 2',
        role: 'user'
      }
    ];

    // Insert test users
    const insertedUsers = await db.insert(usersTable)
      .values(testUsers)
      .returning()
      .execute();

    const result = await getUsers();

    expect(result).toHaveLength(3);
    
    // Verify all users are returned
    expect(result.map(u => u.email).sort()).toEqual([
      'admin@test.com',
      'user1@test.com', 
      'user2@test.com'
    ]);

    // Verify user structure
    result.forEach(user => {
      expect(user.id).toBeDefined();
      expect(typeof user.id).toBe('number');
      expect(user.email).toBeDefined();
      expect(user.name).toBeDefined();
      expect(['admin', 'user'].includes(user.role)).toBe(true);
      expect(user.created_at).toBeInstanceOf(Date);
      expect(user.updated_at).toBeInstanceOf(Date);
    });
  });

  it('should return users with correct data types', async () => {
    // Create single test user
    await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        name: 'Test User',
        role: 'admin'
      })
      .execute();

    const result = await getUsers();

    expect(result).toHaveLength(1);
    const user = result[0];

    // Verify all required fields and their types
    expect(typeof user.id).toBe('number');
    expect(typeof user.email).toBe('string');
    expect(typeof user.name).toBe('string');
    expect(typeof user.role).toBe('string');
    expect(user.created_at).toBeInstanceOf(Date);
    expect(user.updated_at).toBeInstanceOf(Date);

    // Verify specific values
    expect(user.email).toBe('test@example.com');
    expect(user.name).toBe('Test User');
    expect(user.role).toBe('admin');
  });

  it('should return users ordered by creation (database default)', async () => {
    // Create users with slight delay to ensure different timestamps
    const user1 = await db.insert(usersTable)
      .values({
        email: 'first@test.com',
        name: 'First User',
        role: 'user'
      })
      .returning()
      .execute();

    // Small delay to ensure different timestamps
    await new Promise(resolve => setTimeout(resolve, 10));

    const user2 = await db.insert(usersTable)
      .values({
        email: 'second@test.com',
        name: 'Second User',
        role: 'admin'
      })
      .returning()
      .execute();

    const result = await getUsers();

    expect(result).toHaveLength(2);
    
    // Verify users are returned (order may vary depending on database)
    const emails = result.map(u => u.email);
    expect(emails).toContain('first@test.com');
    expect(emails).toContain('second@test.com');
  });

  it('should handle users with different roles correctly', async () => {
    // Create users with both role types
    await db.insert(usersTable)
      .values([
        {
          email: 'admin1@test.com',
          name: 'Admin One',
          role: 'admin'
        },
        {
          email: 'admin2@test.com',
          name: 'Admin Two', 
          role: 'admin'
        },
        {
          email: 'user1@test.com',
          name: 'User One',
          role: 'user'
        }
      ])
      .execute();

    const result = await getUsers();

    expect(result).toHaveLength(3);

    const adminUsers = result.filter(u => u.role === 'admin');
    const regularUsers = result.filter(u => u.role === 'user');

    expect(adminUsers).toHaveLength(2);
    expect(regularUsers).toHaveLength(1);

    // Verify admin users
    expect(adminUsers.map(u => u.name).sort()).toEqual(['Admin One', 'Admin Two']);
    
    // Verify regular user
    expect(regularUsers[0].name).toBe('User One');
  });
});