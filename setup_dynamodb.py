#!/usr/bin/env python3
"""
Setup script for DynamoDB tables required by ECO-route-AI
Run this script to create the necessary DynamoDB tables if they don't exist.
"""

import boto3
from botocore.exceptions import ClientError
from decimal import Decimal
import os

def create_users_table():
    """Create the Users table in DynamoDB"""
    try:
        dynamodb = boto3.resource('dynamodb', region_name='us-east-1')
        
        table_name = 'Users'
        
        # Check if table already exists
        try:
            table = dynamodb.Table(table_name)
            table.load()
            print(f"✅ Table '{table_name}' already exists")
            return True
        except ClientError as e:
            if e.response['Error']['Code'] != 'ResourceNotFoundException':
                raise e
        
        # Create the table
        print(f"🔨 Creating table '{table_name}'...")
        
        table = dynamodb.create_table(
            TableName=table_name,
            KeySchema=[
                {
                    'AttributeName': 'email',
                    'KeyType': 'HASH'  # Partition key
                }
            ],
            AttributeDefinitions=[
                {
                    'AttributeName': 'email',
                    'AttributeType': 'S'  # String
                }
            ],
            BillingMode='PAY_PER_REQUEST'  # On-demand billing
        )
        
        # Wait for table to be created
        print("⏳ Waiting for table to be created...")
        table.wait_until_exists()
        
        print(f"✅ Table '{table_name}' created successfully!")
        return True
        
    except ClientError as e:
        error_code = e.response['Error']['Code']
        error_message = e.response['Error']['Message']
        
        if error_code == 'UnauthorizedOperation':
            print(f"❌ Permission denied: {error_message}")
            print("Make sure your AWS credentials have DynamoDB permissions")
        elif error_code == 'LimitExceededException':
            print(f"❌ AWS limit exceeded: {error_message}")
        else:
            print(f"❌ AWS error: {error_code} - {error_message}")
        
        return False
    except Exception as e:
        print(f"❌ Unexpected error: {str(e)}")
        return False

def check_aws_credentials():
    """Check if AWS credentials are configured"""
    try:
        # Try to create a DynamoDB client to test credentials
        client = boto3.client('dynamodb', region_name='us-east-1')
        client.list_tables()  # Simple operation to test credentials
        print("✅ AWS credentials are configured correctly")
        return True
    except Exception as e:
        print(f"❌ AWS credentials issue: {str(e)}")
        print("\n💡 To fix this:")
        print("1. Install AWS CLI: pip install awscli")
        print("2. Configure credentials: aws configure")
        print("3. Or set environment variables: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY")
        return False

def main():
    """Main setup function"""
    print("🚀 ECO-route-AI DynamoDB Setup")
    print("=" * 40)
    
    # Check AWS credentials first
    if not check_aws_credentials():
        return
    
    print("\n📋 Creating necessary DynamoDB tables...")
    
    # Create tables
    tables_created = 0
    
    if create_users_table():
        tables_created += 1
    
    print(f"\n🎉 Setup complete! {tables_created} table(s) ready.")
    
    if tables_created > 0:
        print("\n✨ Your ECO-route-AI backend is now ready to use!")
        print("🔍 You can view your tables in AWS Console > DynamoDB")

if __name__ == "__main__":
    main()