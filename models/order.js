const pool = require('../config/db');

class Order {
    // Create new order
    static async create({ customerId, items, deliveryAddress = null, notes = null }) {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            // Calculate total amount
            let totalAmount = 0;
            const itemDetails = [];

            for (const item of items) {
                const [productRows] = await connection.execute(
                    'SELECT price, quantity FROM products WHERE id = ?',
                    [item.productId]
                );

                if (productRows.length === 0) {
                    throw new Error(`Product ${item.productId} not found`);
                }

                const product = productRows[0];

                if (product.quantity < item.quantity) {
                    throw new Error(`Insufficient stock for product ${item.productId}. Available: ${product.quantity}`);
                }

                const itemTotal = product.price * item.quantity;
                totalAmount += itemTotal;

                itemDetails.push({
                    productId: item.productId,
                    quantity: item.quantity,
                    price: product.price,
                    total: itemTotal
                });
            }

            // Create order
            const [orderResult] = await connection.execute(
                `INSERT INTO orders (customer_id, total_amount, delivery_address, notes, status) 
                 VALUES (?, ?, ?, ?, 'pending')`,
                [customerId, totalAmount, deliveryAddress, notes]
            );

            const orderId = orderResult.insertId;

            // Add order items and update stock
            for (const item of itemDetails) {
                await connection.execute(
                    'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)',
                    [orderId, item.productId, item.quantity, item.price]
                );

                // Update product stock
                await connection.execute(
                    'UPDATE products SET quantity = quantity - ? WHERE id = ?',
                    [item.quantity, item.productId]
                );

                // Log inventory change
                await connection.execute(
                    `INSERT INTO inventory_log (product_id, quantity_change, change_type, created_by, description) 
                     VALUES (?, ?, ?, ?, ?)`,
                    [item.productId, -item.quantity, 'sale', customerId, `Order #${orderId}`]
                );
            }

            await connection.commit();

            // Return complete order
            return await this.findById(orderId);
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }

    // Find order by ID
    static async findById(id) {
        const [orderRows] = await pool.execute(
            `SELECT o.*, u.name as customer_name, u.email as customer_email, u.phone as customer_phone
             FROM orders o
             LEFT JOIN users u ON o.customer_id = u.id
             WHERE o.id = ?`,
            [id]
        );

        if (orderRows.length === 0) return null;

        const order = orderRows[0];

        // Get order items
        const [itemRows] = await pool.execute(
            `SELECT oi.*, p.name as product_name, p.image_url
             FROM order_items oi
             LEFT JOIN products p ON oi.product_id = p.id
             WHERE oi.order_id = ?`,
            [id]
        );

        order.items = itemRows;

        return order;
    }

    // Update order status
    static async updateStatus(id, status, trackingNumber = null) {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [result] = await connection.execute(
                'UPDATE orders SET status = ?, tracking_number = ?, updated_at = NOW() WHERE id = ?',
                [status, trackingNumber, id]
            );

            // If order is cancelled, restore stock
            if (status === 'cancelled') {
                const [items] = await connection.execute(
                    'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
                    [id]
                );

                for (const item of items) {
                    await connection.execute(
                        'UPDATE products SET quantity = quantity + ? WHERE id = ?',
                        [item.quantity, item.productId]
                    );

                    // Log inventory change
                    await connection.execute(
                        `INSERT INTO inventory_log (product_id, quantity_change, change_type, created_by, description) 
                         VALUES (?, ?, ?, NULL, ?)`,
                        [item.productId, item.quantity, 'return', `Order #${id} cancelled`]
                    );
                }
            }

            await connection.commit();
            return result.affectedRows > 0;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }

    // Get orders by customer
    static async getByCustomer(customerId, filters = {}) {
        let query = `SELECT o.* FROM orders o WHERE o.customer_id = ?`;
        const params = [customerId];

        if (filters.status) {
            query += ' AND o.status = ?';
            params.push(filters.status);
        }

        if (filters.startDate) {
            query += ' AND o.order_date >= ?';
            params.push(filters.startDate);
        }

        if (filters.endDate) {
            query += ' AND o.order_date <= ?';
            params.push(filters.endDate);
        }

        // Sorting
        query += ' ORDER BY o.order_date DESC';

        // Pagination
        const page = parseInt(filters.page) || 1;
        const limit = parseInt(filters.limit) || 10;
        const offset = (page - 1) * limit;

        query += ' LIMIT ? OFFSET ?';
        params.push(limit, offset);

        const [rows] = await pool.execute(query, params);

        // Get order details for each order
        const orders = [];
        for (const order of rows) {
            const fullOrder = await this.findById(order.id);
            orders.push(fullOrder);
        }

        // Get total count
        let countQuery = 'SELECT COUNT(*) as total FROM orders WHERE customer_id = ?';
        const countParams = [customerId];

        if (filters.status) {
            countQuery += ' AND status = ?';
            countParams.push(filters.status);
        }

        const [countRows] = await pool.execute(countQuery, countParams);

        return {
            orders,
            total: countRows[0].total,
            page,
            limit,
            totalPages: Math.ceil(countRows[0].total / limit)
        };
    }

    // Get all orders (admin)
    static async getAll(filters = {}) {
        let query = `SELECT o.*, u.name as customer_name FROM orders o LEFT JOIN users u ON o.customer_id = u.id WHERE 1=1`;
        const params = [];

        if (filters.status) {
            query += ' AND o.status = ?';
            params.push(filters.status);
        }

        if (filters.customerId) {
            query += ' AND o.customer_id = ?';
            params.push(filters.customerId);
        }

        if (filters.startDate) {
            query += ' AND o.order_date >= ?';
            params.push(filters.startDate);
        }

        if (filters.endDate) {
            query += ' AND o.order_date <= ?';
            params.push(filters.endDate);
        }

        if (filters.search) {
            query += ' AND (u.name LIKE ? OR u.email LIKE ?)';
            const searchTerm = `%${filters.search}%`;
            params.push(searchTerm, searchTerm);
        }

        // Sorting
        const sortField = filters.sort || 'order_date';
        const sortOrder = filters.order && filters.order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
        query += ` ORDER BY ${sortField} ${sortOrder}`;

        // Pagination
        const page = parseInt(filters.page) || 1;
        const limit = parseInt(filters.limit) || 20;
        const offset = (page - 1) * limit;

        query += ' LIMIT ? OFFSET ?';
        params.push(limit, offset);

        const [rows] = await pool.execute(query, params);

        // Get order details for each order
        const orders = [];
        for (const order of rows) {
            const fullOrder = await this.findById(order.id);
            orders.push(fullOrder);
        }

        // Get total count
        let countQuery = `SELECT COUNT(*) as total FROM orders o LEFT JOIN users u ON o.customer_id = u.id WHERE 1=1`;
        const countParams = [];

        if (filters.status) {
            countQuery += ' AND o.status = ?';
            countParams.push(filters.status);
        }

        if (filters.search) {
            countQuery += ' AND (u.name LIKE ? OR u.email LIKE ?)';
            const searchTerm = `%${filters.search}%`;
            countParams.push(searchTerm, searchTerm);
        }

        const [countRows] = await pool.execute(countQuery, countParams);

        return {
            orders,
            total: countRows[0].total,
            page,
            limit,
            totalPages: Math.ceil(countRows[0].total / limit)
        };
    }

    // Get sales statistics
    static async getSalesStats(startDate, endDate) {
        const [rows] = await pool.execute(
            `SELECT 
                DATE(order_date) as date,
                COUNT(*) as order_count,
                SUM(total_amount) as total_sales,
                AVG(total_amount) as avg_order_value
             FROM orders 
             WHERE order_date BETWEEN ? AND ?
             GROUP BY DATE(order_date)
             ORDER BY date`,
            [startDate, endDate]
        );

        return rows;
    }
}