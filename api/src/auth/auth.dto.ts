// Request bodies for the auth routes. The ValidationPipe rejects anything that doesn't match (400).
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const lowercase = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.toLowerCase() : value);

export class PasswordDto {
  @ApiProperty({ example: 'Lumbung123', description: 'At least 8 characters with a letter and a number' })
  @IsString()
  @MinLength(8)
  // bcrypt ignores everything after 72 bytes, so longer passwords would give a false sense of strength.
  @MaxLength(72)
  @Matches(/[A-Za-z]/, { message: 'password must contain at least one letter' })
  @Matches(/\d/, { message: 'password must contain at least one number' })
  password!: string;
}

export class RegisterDto extends PasswordDto {
  @ApiProperty({ example: 'Toko Sumber Rejeki' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  businessName!: string;

  @ApiProperty({ example: 'Sri Wahyuni' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @ApiProperty({ example: 'owner@sumberrejeki.id' })
  @Transform(lowercase)
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class LoginDto {
  @ApiProperty({ example: 'owner@sumberrejeki.id' })
  @Transform(lowercase)
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Lumbung123' })
  @IsString()
  @IsNotEmpty()
  password!: string;
}

export class AcceptInviteDto extends PasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  token!: string;

  @ApiProperty({ example: 'Rina Kartika' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;
}
