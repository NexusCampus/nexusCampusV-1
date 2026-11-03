package main

import (
	"context"
	"fmt"
	"log"
	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5/pgxpool"
)

type UserPayload struct {
	UserTagId string  `json:"userTagId"`
	Username  string  `json:"username"`
	Email     string  `json:"email"`
	Role      string  `json:"role"`
	AvatarUrl *string `json:"avatarUrl"`
}

func main() {
	ctx := context.Background()

	dsn := "postgresql://migrator:123@localhost:5432/app"
	dbPool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	defer dbPool.Close()

	app := fiber.New()

	app.Post("/seed", func(c *fiber.Ctx) error {
		var p UserPayload
		if err := c.BodyParser(&p); err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		}

		schemas := []string{"auth", "study", "chat"}

		for _, schemaName := range schemas {
					createTableQuery := fmt.Sprintf(`
						CREATE TABLE IF NOT EXISTS %s.temp_user (
							user_id SERIAL PRIMARY KEY,
							user_tag_id VARCHAR(255) UNIQUE NOT NULL,
							username VARCHAR(255) UNIQUE NOT NULL,
							email VARCHAR(255) UNIQUE NOT NULL,
							role VARCHAR(50) DEFAULT 'USER',
							avatar_url TEXT,
							created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
						);
					`, schemaName)
					
					if _, err := dbPool.Exec(ctx, createTableQuery); err != nil {
						return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
							"error": fmt.Sprintf("Failed creating table in %s: %v", schemaName, err),
						})
					}
					insertQuery := fmt.Sprintf(`
						INSERT INTO %s.temp_user (user_tag_id, username, email, role, avatar_url) 
						VALUES ($1, $2, $3, $4, $5) 
						ON CONFLICT (email) DO UPDATE SET 
							username = EXCLUDED.username,
							user_tag_id = EXCLUDED.user_tag_id,
							role = EXCLUDED.role,
							avatar_url = EXCLUDED.avatar_url;
					`, schemaName)

					if _, err := dbPool.Exec(ctx, insertQuery, p.UserTagId, p.Username, p.Email, p.Role, p.AvatarUrl); err != nil {
						return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
							"error": fmt.Sprintf("Failed seeding %s schema: %v", schemaName, err),
						})
					}
				}
		return c.JSON(fiber.Map{
			"status":  "success",
			"message": "tempUser successfully seeded across auth, study, and chat schemas.",
		})
	})
	log.Fatal(app.Listen(":6969"))
}