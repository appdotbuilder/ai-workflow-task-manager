import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type UpdateUserInput, type CreateUserInput } from '../schema';
import { updateUser } from '../handlers/update_user';
import { eq } from 'drizzle-orm';

// Test user creation input
const testUserInput: CreateUserInput = {
  email: 'test@example.com',
  name: 'Test User',
  role: 'user'
};

const anotherUserInput: CreateUserInput = {
  email: 'another@example.com',
  name: 'Another User',
  role: 'admin'
};

describe('updateUser', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should update user name only', async () => {
    // Create a test user first
    const [createdUser] = await db.insert(usersTable)
      .values({
        email: testUserInput.email,
        name: testUserInput.name,
        role: testUserInput.role
      })
      .returning()
      .execute();

    const updateInput: UpdateUserInput = {
      id: createdUser.id,
      name: 'Updated Name'
    };

    const result = await updateUser(updateInput);

    // Verify the update
    expect(result.id).toEqual(createdUser.id);
    expect(result.name).toEqual('Updated Name');
    expect(result.email).toEqual(testUserInput.email);
    expect(result.role).toEqual(testUserInput.role);
    expect(result.updated_at).toBeInstanceOf(Date);
    expect(result.updated_at.getTime()).toBeGreaterThan(result.created_at.getTime());
  });

  it('should update user email only', async () => {
    // Create a test user first
    const [createdUser] = await db.insert(usersTable)
      .values({
        email: testUserInput.email,
        name: testUserInput.name,
        role: testUserInput.role
      })
      .returning()
      .execute();

    const updateInput: UpdateUserInput = {
      id: createdUser.id,
      email: 'updated@example.com'
    };

    const result = await updateUser(updateInput);

    // Verify the update
    expect(result.id).toEqual(createdUser.id);
    expect(result.email).toEqual('updated@example.com');
    expect(result.name).toEqual(testUserInput.name);
    expect(result.role).toEqual(testUserInput.role);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update user role only', async () => {
    // Create a test user first
    const [createdUser] = await db.insert(usersTable)
      .values({
        email: testUserInput.email,
        name: testUserInput.name,
        role: testUserInput.role
      })
      .returning()
      .execute();

    const updateInput: UpdateUserInput = {
      id: createdUser.id,
      role: 'admin'
    };

    const result = await updateUser(updateInput);

    // Verify the update
    expect(result.id).toEqual(createdUser.id);
    expect(result.role).toEqual('admin');
    expect(result.email).toEqual(testUserInput.email);
    expect(result.name).toEqual(testUserInput.name);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update multiple fields at once', async () => {
    // Create a test user first
    const [createdUser] = await db.insert(usersTable)
      .values({
        email: testUserInput.email,
        name: testUserInput.name,
        role: testUserInput.role
      })
      .returning()
      .execute();

    const updateInput: UpdateUserInput = {
      id: createdUser.id,
      email: 'multiupdate@example.com',
      name: 'Multi Update User',
      role: 'admin'
    };

    const result = await updateUser(updateInput);

    // Verify all updates
    expect(result.id).toEqual(createdUser.id);
    expect(result.email).toEqual('multiupdate@example.com');
    expect(result.name).toEqual('Multi Update User');
    expect(result.role).toEqual('admin');
    expect(result.updated_at).toBeInstanceOf(Date);
    expect(result.updated_at.getTime()).toBeGreaterThan(result.created_at.getTime());
  });

  it('should save updates to database', async () => {
    // Create a test user first
    const [createdUser] = await db.insert(usersTable)
      .values({
        email: testUserInput.email,
        name: testUserInput.name,
        role: testUserInput.role
      })
      .returning()
      .execute();

    const updateInput: UpdateUserInput = {
      id: createdUser.id,
      name: 'Database Update Test'
    };

    await updateUser(updateInput);

    // Query the database directly to verify the update was saved
    const updatedUsers = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, createdUser.id))
      .execute();

    expect(updatedUsers).toHaveLength(1);
    expect(updatedUsers[0].name).toEqual('Database Update Test');
    expect(updatedUsers[0].email).toEqual(testUserInput.email);
    expect(updatedUsers[0].role).toEqual(testUserInput.role);
    expect(updatedUsers[0].updated_at).toBeInstanceOf(Date);
  });

  it('should throw error when user does not exist', async () => {
    const updateInput: UpdateUserInput = {
      id: 999999, // Non-existent user ID
      name: 'Non-existent User'
    };

    await expect(updateUser(updateInput)).rejects.toThrow(/User with id 999999 not found/i);
  });

  it('should throw error when email is already in use', async () => {
    // Create two test users
    const [user1] = await db.insert(usersTable)
      .values({
        email: testUserInput.email,
        name: testUserInput.name,
        role: testUserInput.role
      })
      .returning()
      .execute();

    await db.insert(usersTable)
      .values({
        email: anotherUserInput.email,
        name: anotherUserInput.name,
        role: anotherUserInput.role
      })
      .returning()
      .execute();

    // Try to update user1's email to user2's email
    const updateInput: UpdateUserInput = {
      id: user1.id,
      email: anotherUserInput.email
    };

    await expect(updateUser(updateInput)).rejects.toThrow(/Email another@example.com is already in use/i);
  });

  it('should allow updating to the same email (no change)', async () => {
    // Create a test user first
    const [createdUser] = await db.insert(usersTable)
      .values({
        email: testUserInput.email,
        name: testUserInput.name,
        role: testUserInput.role
      })
      .returning()
      .execute();

    const updateInput: UpdateUserInput = {
      id: createdUser.id,
      email: testUserInput.email, // Same email as before
      name: 'Updated Name'
    };

    const result = await updateUser(updateInput);

    // Should succeed since it's the same email
    expect(result.id).toEqual(createdUser.id);
    expect(result.email).toEqual(testUserInput.email);
    expect(result.name).toEqual('Updated Name');
  });

  it('should handle partial updates correctly', async () => {
    // Create a test user first
    const [createdUser] = await db.insert(usersTable)
      .values({
        email: testUserInput.email,
        name: testUserInput.name,
        role: testUserInput.role
      })
      .returning()
      .execute();

    // Update with only ID (no other fields)
    const updateInput: UpdateUserInput = {
      id: createdUser.id
    };

    const result = await updateUser(updateInput);

    // Should return the user with only updated_at changed
    expect(result.id).toEqual(createdUser.id);
    expect(result.email).toEqual(testUserInput.email);
    expect(result.name).toEqual(testUserInput.name);
    expect(result.role).toEqual(testUserInput.role);
    expect(result.updated_at).toBeInstanceOf(Date);
    expect(result.updated_at.getTime()).toBeGreaterThan(result.created_at.getTime());
  });
});