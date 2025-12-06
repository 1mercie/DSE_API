const pool = require('../config/db');
const bcrypt = require('bcryptjs');

class User {
    // Create new user
    static async create({ name, email, password, role = 'customer', phone = null }) {
        const hashedPassword = await bcrypt.hash(password, 10);

        const [result] = await pool.execute(
            `INSERT INTO users (name, email, password, role, phone, created_at) 
             VALUES (?, ?, ?, ?, ?, NOW())`,
            [name, email, hashedPassword, role, phone]
        );

        return result.insertId;
    }

    // Find user by email
    static async findByEmail(email) {
        const [rows] = await pool.execute(
            'SELECT * FROM users WHERE email = ?',
            [email]
        );
        return rows[0];
    }

    // Find user by ID
    static async findById(id) {
        const [rows] = await pool.execute(
            'SELECT id, name, email, role, phone, created_at FROM users WHERE id = ?',
            [id]
        );
        return rows[0];
    }

    // Update user
    static async update(id, updates) {
        const fields = [];
        const values = [];

        if (updates.name) {
            fields.push('name = ?');
            values.push(updates.name);
        }

        if (updates.phone) {
            fields.push('phone = ?');
            values.push(updates.phone);
        }

        if (updates.password) {
            const hashedPassword = await bcrypt.hash(updates.password, 10);
            fields.push('password = ?');
            values.push(hashedPassword);
        }

        if (fields.length === 0) return false;

        values.push(id);

        const [result] = await pool.execute(
            `UPDATE users SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`,
            values
        );

        return result.affectedRows > 0;
    }

    // Compare password
    static async comparePassword(candidatePassword, hashedPassword) {
        return await bcrypt.compare(candidatePassword, hashedPassword);
    }

    // Get all users (admin only)
    static async getAll(page = 1, limit = 20, role = null) {
        const offset = (page - 1) * limit;
        let query = 'SELECT id, name, email, role, phone, created_at FROM users';
        const params = [];

        if (role) {
            query += ' WHERE role = ?';
            params.push(role);
        }

        query += ' LIMIT ? OFFSET ?';
        params.push(limit, offset);

        const [rows] = await pool.execute(query, params);

        // Get total count
        let countQuery = 'SELECT COUNT(*) as total FROM users';
        if (role) {
            countQuery += ' WHERE role = ?';
        }
        const [countRows] = await pool.execute(countQuery, role ? [role] : []);

        return {
            users: rows,
            total: countRows[0].total,
            page,
            limit,
            totalPages: Math.ceil(countRows[0].total / limit)
        };
    }
}

module.exports = User;